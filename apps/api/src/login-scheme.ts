import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'

// Which form a user's login password takes (docs/e2ee-design.md 2.5).
// New accounts send a value derived from the password, which proves it
// without revealing it or the key it also opens; accounts made before that
// send the password itself until their first login after it.

export const loginSchemeApp = new OpenAPIHono<{ Bindings: AuthBindings }>()

const errorSchema = z.object({ error: z.string() })

/** Recorded for a user who signed up or moved to the derived value. */
export function markDerived(db: D1Database, userId: string) {
  return db
    .prepare(
      `INSERT INTO login_derived (user_id, derived_at) VALUES (?, ?)
       ON CONFLICT(user_id) DO NOTHING`,
    )
    .bind(userId, Date.now())
}

loginSchemeApp.openapi(
  createRoute({
    method: 'post',
    path: '/',
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: z.object({ email: z.string().email().max(254) }).strict(),
          },
        },
      },
    },
    responses: {
      200: {
        content: {
          'application/json': {
            schema: z.object({
              /** Sign in with the password itself, then move it. */
              legacy: z.boolean(),
            }),
          },
        },
        description:
          'How to send the login password. Unknown addresses answer as current accounts do.',
      },
      400: {
        content: { 'application/json': { schema: errorSchema } },
        description: 'Invalid request',
      },
      429: {
        content: { 'application/json': { schema: errorSchema } },
        description: 'Too many requests',
      },
    },
  }),
  async (c) => {
    const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
    const { success } = await c.env.AUTH_RATE_LIMITER.limit({
      key: `${ip}:login-scheme`,
    })
    if (!success) {
      c.header('Retry-After', '60')
      return c.json({ error: 'Too many requests' }, 429)
    }
    const { email } = c.req.valid('json')
    const row = await c.env.DB.prepare(
      `SELECT 1 AS legacy FROM user
       WHERE email = ?
         AND EXISTS (SELECT 1 FROM account
           WHERE account.user_id = user.id AND provider_id = 'credential')
         AND NOT EXISTS (SELECT 1 FROM login_derived
           WHERE login_derived.user_id = user.id)`,
    )
      .bind(email.trim().toLowerCase())
      .first<{ legacy: number }>()
    c.header('Cache-Control', 'no-store')
    return c.json({ legacy: !!row }, 200)
  },
)

loginSchemeApp.openapi(
  createRoute({
    method: 'post',
    path: '/derived',
    responses: {
      204: { description: 'Recorded' },
      400: {
        content: { 'application/json': { schema: errorSchema } },
        description: 'Invalid request',
      },
      401: {
        content: { 'application/json': { schema: errorSchema } },
        description: 'Unauthorized',
      },
      409: {
        content: { 'application/json': { schema: errorSchema } },
        description: 'The signed-in user changed',
      },
    },
  }),
  async (c) => {
    const session = await createAuth(c.env).api.getSession({
      headers: c.req.raw.headers,
    })
    if (!session) return c.json({ error: 'Unauthorized' }, 401)
    const expected = c.req.header('X-Expected-User')
    if (!expected) return c.json({ error: 'Invalid request' }, 400)
    if (expected !== session.user.id)
      return c.json({ error: 'The signed-in user changed' }, 409)
    await markDerived(c.env.DB, session.user.id).run()
    return c.body(null, 204)
  },
)
