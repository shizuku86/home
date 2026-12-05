import { Hono } from 'hono'
import type { Context, Next } from 'hono'
import { z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { movedInto } from './plaintext-purge'

// Items (日用品・食品) moved to encrypted storage (docs/e2ee-design.md
// stage 8): `/api/v1/items/sealed` says where they are and records the
// move, deleting the plaintext rows in the same batch. The items become
// encrypted items (sealed-items API) the browser reads and writes.

type ItemsEnv = { Bindings: AuthBindings; Variables: { userId: string } }

async function signedIn(c: Context<ItemsEnv>, next: Next) {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  c.set('userId', session.user.id)
  c.header('Cache-Control', 'no-store')
  await next()
}

/** Where this user's items went, once moved. */
export async function itemsSealedState(db: D1Database, userId: string) {
  const rows = await db
    .prepare('SELECT audience_id FROM items_sealed WHERE user_id = ?')
    .bind(userId)
    .all<{ audience_id: unknown }>()
  const id = rows.results.at(0)?.audience_id
  return typeof id === 'string' ? { audienceId: id } : undefined
}

/** Raised by every change to the items (migration 0043). */
async function itemsRevision(db: D1Database, userId: string) {
  const row = await db
    .prepare('SELECT revision FROM items_revision WHERE user_id = ?')
    .bind(userId)
    .first<{ revision: number }>()
  return row?.revision ?? 0
}

const moveSchema = z
  .object({
    audienceId: z
      .string()
      .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
    /** GET's `revision`, read before the move read the items. */
    revision: z.number().int().min(0),
  })
  .strict()

export const itemsSealedApp = new Hono<ItemsEnv>()
itemsSealedApp.use('*', signedIn)

itemsSealedApp.get('/', async (c) => {
  const userId = c.get('userId')
  const [sealed, revision] = await Promise.all([
    itemsSealedState(c.env.DB, userId),
    itemsRevision(c.env.DB, userId),
  ])
  return c.json({
    sealed: !!sealed,
    audienceId: sealed?.audienceId ?? null,
    revision,
  })
})

itemsSealedApp.post('/', async (c) => {
  const userId = c.get('userId')
  // The move names the user it was prepared for (as in keys.ts).
  if (c.req.header('X-Expected-User') !== userId)
    return c.json({ error: 'Invalid request' }, 400)
  const parsed = moveSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid request' }, 400)
  const { audienceId, revision } = parsed.data
  const db = c.env.DB
  // Only over what the move read, and only once every item is in the
  // user's audience; the plaintext rows go in the same batch.
  await db.batch([
    db
      .prepare(
        `INSERT INTO items_sealed (user_id, audience_id, sealed_at)
         SELECT ?1, ?2, ?3 WHERE COALESCE(
           (SELECT revision FROM items_revision WHERE user_id = ?1), 0) = ?4
           AND ${movedInto('tracked_item', 7)}
         ON CONFLICT(user_id) DO NOTHING`,
      )
      .bind(userId, audienceId, Date.now(), revision),
    db
      .prepare(
        `DELETE FROM tracked_item WHERE user_id = ?1 AND EXISTS (
           SELECT 1 FROM items_sealed WHERE user_id = ?1 AND audience_id = ?2)`,
      )
      .bind(userId, audienceId),
  ])
  const sealed = await itemsSealedState(db, userId)
  if (sealed?.audienceId !== audienceId)
    return c.json({ error: 'The items changed; move them again' }, 409)
  return c.body(null, 204)
})
