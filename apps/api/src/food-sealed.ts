import { Hono } from 'hono'
import type { Context, Next } from 'hono'
import { z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import type { PhotoBindings } from './record-photos'

// Meal and cooking records and their photos, moved to encrypted storage
// (docs/e2ee-design.md stage 7). The records become encrypted items
// (sealed-items API); the photos become encrypted blobs here, which the
// browser encrypts before sending and decrypts after reading: the server
// keeps bytes it cannot read, and the keys are inside the records.

type FoodEnv = { Bindings: PhotoBindings; Variables: { userId: string } }

async function signedIn(c: Context<FoodEnv>, next: Next) {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  c.set('userId', session.user.id)
  c.header('Cache-Control', 'no-store')
  await next()
}

/** Where this user's food records went, once moved. */
export async function foodSealedState(db: D1Database, userId: string) {
  const rows = await db
    .prepare('SELECT audience_id FROM food_sealed WHERE user_id = ?')
    .bind(userId)
    .all<{ audience_id: unknown }>()
  const id = rows.results.at(0)?.audience_id
  return typeof id === 'string' ? { audienceId: id } : undefined
}

/** Raised by every change to the records and photos (migration 0042). */
async function foodRevision(db: D1Database, userId: string) {
  const row = await db
    .prepare('SELECT revision FROM food_revision WHERE user_id = ?')
    .bind(userId)
    .first<{ revision: number }>()
  return row?.revision ?? 0
}

/** Deletes the plaintext photo images of a user whose records moved. */
async function purgePlainImages(bucket: R2Bucket, userId: string) {
  let cursor: string | undefined
  do {
    const listed = await bucket.list({
      prefix: `photos/${userId}/`,
      cursor,
      limit: 1000,
    })
    if (listed.objects.length)
      await bucket.delete(listed.objects.map((object) => object.key))
    cursor = listed.truncated ? listed.cursor : undefined
  } while (cursor)
}

/** An id as the store makes them (lowercase hex, any UUID version). */
const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

/** `/api/v1/food/sealed`: the move's state, and recording it. */
export const foodSealedApp = new Hono<FoodEnv>()
foodSealedApp.use('*', signedIn)

foodSealedApp.get('/', async (c) => {
  const userId = c.get('userId')
  const [sealed, revision] = await Promise.all([
    foodSealedState(c.env.DB, userId),
    foodRevision(c.env.DB, userId),
  ])
  return c.json({
    sealed: !!sealed,
    audienceId: sealed?.audienceId ?? null,
    revision,
  })
})

const moveSchema = z
  .object({
    audienceId: uuid,
    /** GET's `revision`, read before the move read the records. */
    revision: z.number().int().min(0),
  })
  .strict()

foodSealedApp.post('/', async (c) => {
  const userId = c.get('userId')
  // The move names the user it was prepared for (as in keys.ts).
  if (c.req.header('X-Expected-User') !== userId)
    return c.json({ error: 'Invalid request' }, 400)
  const parsed = moveSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid request' }, 400)
  const { audienceId, revision } = parsed.data
  const db = c.env.DB
  const moved = `EXISTS (SELECT 1 FROM food_sealed
    WHERE user_id = ?1 AND audience_id = ?2)`
  // Only over what the move read; the plaintext rows go in the same batch.
  await db.batch([
    db
      .prepare(
        `INSERT INTO food_sealed (user_id, audience_id, sealed_at)
         SELECT ?1, ?2, ?3 WHERE COALESCE(
           (SELECT revision FROM food_revision WHERE user_id = ?1), 0) = ?4
         ON CONFLICT(user_id) DO NOTHING`,
      )
      .bind(userId, audienceId, Date.now(), revision),
    ...['record_photo', 'meal_record', 'cooking_record'].map((table) =>
      db
        .prepare(`DELETE FROM ${table} WHERE user_id = ?1 AND ${moved}`)
        .bind(userId, audienceId),
    ),
  ])
  const sealed = await foodSealedState(db, userId)
  if (sealed?.audienceId !== audienceId)
    return c.json({ error: 'The records changed; move them again' }, 409)
  // The images last: if this fails, the move is still recorded, and
  // recording it again (same audience) deletes the rest.
  await purgePlainImages(c.env.MEDIA, userId)
  return c.body(null, 204)
})

/** The largest encrypted blob: a shrunk photo and the cipher's overhead. */
export const maxBlobBytes = 5 * 1024 * 1024 + 1024
/** Blobs one user may keep. */
export const blobsPerUser = 20_000

const blobKey = (owner: string, id: string) => `blobs/${owner}/${id}`

/**
 * `/api/v1/blobs/{id}`: encrypted bytes, kept for their owner. The id is
 * chosen by the browser (the cipher binds it), and a blob never changes:
 * PUT creates it once, DELETE removes it.
 */
export const blobsApp = new Hono<FoodEnv>()
blobsApp.use('*', signedIn)

blobsApp.put('/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  if (!uuid.safeParse(id).success)
    return c.json({ error: 'Invalid request' }, 400)
  const declared = c.req.header('Content-Length')
  if (declared && Number(declared) > maxBlobBytes)
    return c.json({ error: 'Too large' }, 413)
  const bytes = new Uint8Array(await c.req.arrayBuffer())
  if (bytes.byteLength > maxBlobBytes)
    return c.json({ error: 'Too large' }, 413)
  if (!bytes.byteLength) return c.json({ error: 'Invalid request' }, 400)
  const db = c.env.DB
  const existing = await db
    .prepare('SELECT owner_id, size FROM sealed_blob WHERE id = ?')
    .bind(id)
    .first<{ owner_id: string; size: number }>()
  // Sent again after an answer was lost: the same bytes are already kept.
  if (existing)
    return existing.owner_id === userId && existing.size === bytes.byteLength
      ? c.body(null, 204)
      : c.json({ error: 'Conflict' }, 409)
  const added = await db
    .prepare(
      `INSERT INTO sealed_blob (id, owner_id, size, created_at)
       SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM sealed_blob WHERE owner_id = ?2) < ?5
       ON CONFLICT(id) DO NOTHING`,
    )
    .bind(id, userId, bytes.byteLength, Date.now(), blobsPerUser)
    .run()
  if (!added.meta.changes) return c.json({ error: 'Conflict' }, 409)
  try {
    await c.env.MEDIA.put(blobKey(userId, id), bytes, {
      httpMetadata: { contentType: 'application/octet-stream' },
    })
  } catch (cause) {
    await db
      .prepare('DELETE FROM sealed_blob WHERE id = ? AND owner_id = ?')
      .bind(id, userId)
      .run()
    throw cause
  }
  return c.body(null, 201)
})

blobsApp.get('/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const row = await c.env.DB.prepare(
    'SELECT 1 AS found FROM sealed_blob WHERE id = ? AND owner_id = ?',
  )
    .bind(id, userId)
    .first()
  if (!row) return c.json({ error: 'Not found' }, 404)
  const object = await c.env.MEDIA.get(blobKey(userId, id))
  if (!object) return c.json({ error: 'Not found' }, 404)
  return c.body(object.body, 200, {
    'Content-Type': 'application/octet-stream',
    // A blob never changes; it is private, so no shared cache keeps it.
    'Cache-Control': 'private, max-age=31536000, immutable',
  })
})

blobsApp.delete('/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const row = await c.env.DB.prepare(
    'SELECT 1 AS found FROM sealed_blob WHERE id = ? AND owner_id = ?',
  )
    .bind(id, userId)
    .first()
  if (!row) return c.body(null, 204)
  await c.env.MEDIA.delete(blobKey(userId, id))
  await c.env.DB.prepare(
    'DELETE FROM sealed_blob WHERE id = ? AND owner_id = ?',
  )
    .bind(id, userId)
    .run()
  return c.body(null, 204)
})
