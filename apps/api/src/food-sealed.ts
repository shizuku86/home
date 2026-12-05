import { Hono } from 'hono'
import type { Context, Next } from 'hono'
import { z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import { movedInto } from './plaintext-purge'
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
    .prepare(
      'SELECT audience_id, images_purged FROM food_sealed WHERE user_id = ?',
    )
    .bind(userId)
    .all<{ audience_id: unknown; images_purged: unknown }>()
  const row = rows.results.at(0)
  return typeof row?.audience_id === 'string'
    ? { audienceId: row.audience_id, imagesPurged: row.images_purged === 1 }
    : undefined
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
    /** The plaintext images are gone too: nothing is left to do. */
    finished: sealed?.imagesPurged ?? false,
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
           AND ${movedInto('meal_record', 4)}
           AND ${movedInto('cooking_record', 5)}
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
  // The images last. Should this fail, the move is still recorded, and
  // GET says it is not finished: the browser sends this again (with the
  // same audience), which deletes the rest.
  if (!sealed.imagesPurged) {
    await purgePlainImages(c.env.MEDIA, userId)
    await db
      .prepare('UPDATE food_sealed SET images_purged = 1 WHERE user_id = ?')
      .bind(userId)
      .run()
  }
  return c.body(null, 204)
})

/** The largest encrypted blob: a shrunk photo and the cipher's overhead. */
export const maxBlobBytes = 5 * 1024 * 1024 + 1024
/** Blobs one user may keep. */
export const blobsPerUser = 20_000

/**
 * Where a blob's bytes are: their digest is part of the key, so bytes are
 * never replaced, and a row names only bytes that were stored.
 */
const blobKey = (owner: string, id: string, digest: string) =>
  `blobs/${owner}/${id}/${digest}`

async function digestOf(bytes: Uint8Array) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('')
}

type BlobRow = { owner_id: string; digest: string }

/**
 * `/api/v1/blobs/{id}`: encrypted bytes, kept for their owner. The id is
 * chosen by the browser (the cipher binds it), and a blob never changes:
 * PUT creates it once (sending the same bytes again is accepted), DELETE
 * removes it.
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
  const digest = await digestOf(bytes)
  const db = c.env.DB
  const kept = () =>
    db
      .prepare('SELECT owner_id, digest FROM sealed_blob WHERE id = ?')
      .bind(id)
      .first<BlobRow>()
  const same = (row: BlobRow) =>
    row.owner_id === userId && row.digest === digest
  const existing = await kept()
  // Sent again after an answer was lost: the same bytes are already kept.
  if (existing)
    return same(existing)
      ? c.body(null, 204)
      : c.json({ error: 'Conflict' }, 409)
  const { count } = (await db
    .prepare('SELECT COUNT(*) AS count FROM sealed_blob WHERE owner_id = ?')
    .bind(userId)
    .first<{ count: number }>()) ?? { count: 0 }
  if (count >= blobsPerUser) return c.json({ error: 'Too many' }, 409)
  // The bytes first, then the row: a row only ever names stored bytes.
  const key = blobKey(userId, id, digest)
  await c.env.MEDIA.put(key, bytes, {
    httpMetadata: { contentType: 'application/octet-stream' },
  })
  const added = await db
    .prepare(
      `INSERT INTO sealed_blob (id, owner_id, size, digest, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5
       WHERE (SELECT COUNT(*) FROM sealed_blob WHERE owner_id = ?2) < ?6
       ON CONFLICT(id) DO NOTHING`,
    )
    .bind(id, userId, bytes.byteLength, digest, Date.now(), blobsPerUser)
    .run()
  if (added.meta.changes) return c.body(null, 201)
  // Another request took the id (or the last place) meanwhile.
  const winner = await kept()
  if (winner && same(winner)) return c.body(null, 204)
  await c.env.MEDIA.delete(key)
  return c.json({ error: 'Conflict' }, 409)
})

blobsApp.get('/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const row = await c.env.DB.prepare(
    'SELECT digest FROM sealed_blob WHERE id = ? AND owner_id = ?',
  )
    .bind(id, userId)
    .first<{ digest: string }>()
  if (!row) return c.json({ error: 'Not found' }, 404)
  const object = await c.env.MEDIA.get(blobKey(userId, id, row.digest))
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
    'DELETE FROM sealed_blob WHERE id = ? AND owner_id = ? RETURNING digest',
  )
    .bind(id, userId)
    .first<{ digest: string }>()
  // The row first: should deleting the bytes fail, nothing names them.
  if (row) await c.env.MEDIA.delete(blobKey(userId, id, row.digest))
  return c.body(null, 204)
})
