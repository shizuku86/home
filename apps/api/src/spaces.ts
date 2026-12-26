import { Hono } from 'hono'
import { z } from '@hono/zod-openapi'

import { signedIn } from './signed-in'
import type { SignedInEnv } from './signed-in'

// Where each kind of a user's records is kept (docs/e2ee-design.md): the
// audience the browser made for the books (`library`), the items, the
// meals (`food`), the sleep records, the ひとりごと posts (`monologue`)
// the 名言集 quotes (`quotes`) and the calendar's events (`calendar`).
// `/api/v1/spaces/{space}` reads it and records it once; the first one
// recorded stays, so two devices that start at once end in the same place.

export const spaces = [
  'library',
  'items',
  'food',
  'sleep',
  'monologue',
  'quotes',
  'calendar',
] as const

const spaceSchema = z.enum(spaces)
const recordSchema = z
  .object({
    audienceId: z
      .string()
      .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
  })
  .strict()

async function audienceOf(db: D1Database, userId: string, space: string) {
  const row = await db
    .prepare(
      'SELECT audience_id FROM sealed_space WHERE user_id = ? AND space = ?',
    )
    .bind(userId, space)
    .first<{ audience_id: string }>()
  return row?.audience_id ?? null
}

export const spacesApp = new Hono<SignedInEnv>()
spacesApp.use('*', signedIn)

spacesApp.get('/:space', async (c) => {
  const space = spaceSchema.safeParse(c.req.param('space'))
  if (!space.success) return c.json({ error: 'Not found' }, 404)
  return c.json({
    audienceId: await audienceOf(c.env.DB, c.get('userId'), space.data),
  })
})

spacesApp.post('/:space', async (c) => {
  const userId = c.get('userId')
  const space = spaceSchema.safeParse(c.req.param('space'))
  if (!space.success) return c.json({ error: 'Not found' }, 404)
  // Names the user it was prepared for (as in keys.ts).
  if (c.req.header('X-Expected-User') !== userId)
    return c.json({ error: 'Invalid request' }, 400)
  const parsed = recordSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid request' }, 400)
  await c.env.DB.prepare(
    `INSERT INTO sealed_space (user_id, space, audience_id, created_at)
     VALUES (?, ?, ?, ?) ON CONFLICT(user_id, space) DO NOTHING`,
  )
    .bind(userId, space.data, parsed.data.audienceId, Date.now())
    .run()
  // The one recorded first, this one or another device's.
  return c.json({
    audienceId: await audienceOf(c.env.DB, userId, space.data),
  })
})
