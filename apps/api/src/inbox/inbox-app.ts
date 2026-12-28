import { createRoute, z } from '@hono/zod-openapi'
import { createApiApp } from '../http/api-app'
import { errorResponse, json, okResponse } from '../http/openapi-responses'
import { isWrite, signedInUser } from '../http/signed-in-user'
import type { ApiBindings } from '../bindings'
import { inboxKinds } from './inbox-kinds'
import { inboxTokenHash, newInboxToken } from './inbox-token'

// The user's own side of the inbox (docs/food-inbox.md), from the web app:
// the write-only key (made, made anew, given up) and what came, sealed, to
// open on the device and delete once moved into the records.

type InboxEnv = { Bindings: ApiBindings; Variables: { inboxUserId: string } }

const inboxErrors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Forbidden'),
  404: errorResponse('Not found'),
  409: errorResponse('Conflict'),
}

export const inboxApp = createApiApp<InboxEnv>()
inboxApp.use('*', async (c, next) => {
  // Only the web app makes the key and empties the inbox.
  const user = await signedInUser(c, { write: isWrite(c), webAppOnly: true })
  if (user instanceof Response) return user
  c.set('inboxUserId', user.id)
  c.header('Cache-Control', 'no-store')
  return next()
})

const tokenState = z.object({
  /** When the key in use was made (ms); null without one. */
  createdAt: z.number().int().nullable(),
})

inboxApp.openapi(
  createRoute({
    method: 'get',
    path: '/token',
    responses: {
      200: json(tokenState, 'Whether there is a key, and since when'),
      ...inboxErrors,
    },
  }),
  async (c) => {
    const row = await c.env.DB.prepare(
      `SELECT created_at FROM inbox_token WHERE user_id = ?`,
    )
      .bind(c.get('inboxUserId'))
      .first<{ created_at: number }>()
    return c.json({ createdAt: row?.created_at ?? null }, 200)
  },
)

inboxApp.openapi(
  createRoute({
    method: 'put',
    path: '/token',
    responses: {
      200: json(
        z.object({ token: z.string(), createdAt: z.number().int() }),
        'A new key, shown this once; the one before no longer works',
      ),
      ...inboxErrors,
    },
  }),
  async (c) => {
    const token = newInboxToken()
    const now = Date.now()
    await c.env.DB.prepare(
      `INSERT INTO inbox_token (user_id, token_hash, created_at) VALUES (?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET
        token_hash = excluded.token_hash, created_at = excluded.created_at`,
    )
      .bind(c.get('inboxUserId'), await inboxTokenHash(token), now)
      .run()
    return c.json({ token, createdAt: now }, 200)
  },
)

inboxApp.openapi(
  createRoute({
    method: 'delete',
    path: '/token',
    responses: { 200: okResponse, ...inboxErrors },
  }),
  async (c) => {
    await c.env.DB.prepare(`DELETE FROM inbox_token WHERE user_id = ?`)
      .bind(c.get('inboxUserId'))
      .run()
    return c.json({ ok: true as const }, 200)
  },
)

inboxApp.openapi(
  createRoute({
    method: 'get',
    path: '/items',
    request: {
      query: z.object({
        // A page that does not say it takes meals (open since before
        // there were any) is given foods only: it drops the rest.
        meals: z.literal('1').optional(),
      }),
    },
    responses: {
      200: json(
        z.object({
          items: z.array(
            z.object({
              id: z.string(),
              keyVersion: z.number().int(),
              sealed: z.string(),
              createdAt: z.number().int(),
            }),
          ),
        }),
        'What came, oldest first, sealed to the user’s receiving key',
      ),
      ...inboxErrors,
    },
  }),
  async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT id, key_version, sealed, created_at FROM inbox_item
      WHERE user_id = ? AND kind IN (SELECT value FROM json_each(?))
      ORDER BY created_at, id`,
    )
      .bind(
        c.get('inboxUserId'),
        JSON.stringify(c.req.valid('query').meals ? inboxKinds : ['food']),
      )
      .all<{
        id: string
        key_version: number
        sealed: string
        created_at: number
      }>()
    return c.json(
      {
        items: results.map((row) => ({
          id: row.id,
          keyVersion: row.key_version,
          sealed: row.sealed,
          createdAt: row.created_at,
        })),
      },
      200,
    )
  },
)

inboxApp.openapi(
  createRoute({
    method: 'delete',
    path: '/items/{id}',
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: { 200: okResponse, ...inboxErrors },
  }),
  async (c) => {
    // Gone already (another tab moved it) is done too.
    await c.env.DB.prepare(
      `DELETE FROM inbox_item WHERE id = ? AND user_id = ?`,
    )
      .bind(c.req.valid('param').id, c.get('inboxUserId'))
      .run()
    return c.json({ ok: true as const }, 200)
  },
)
