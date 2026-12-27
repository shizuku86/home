import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { currentKey } from '../keys/current-key'
import { body, errorResponse, json } from '../http/openapi-responses'
import type { ApiBindings } from '../bindings'
import { fromBase64Url, toBase64Url } from './base64url'
import { foodFields } from './food-fields'
import { bearerToken, inboxTokenHash } from './inbox-token'
import { sealTo } from './seal-to'

// The inbox's way in (docs/food-inbox.md): an assistant such as a ChatGPT
// GPT puts a food in with the user's write-only key, and can do nothing
// else, not even read back what it put. The server seals what came to the
// user's receiving key at once and keeps only that.

type DropEnv = { Bindings: ApiBindings; Variables: { dropUserId: string } }

/** Foods waiting for the user's devices, at most. */
export const INBOX_LIMIT = 200

const dropErrors = {
  400: json(
    z.object({
      error: z.string(),
      issues: z
        .array(z.object({ path: z.string(), message: z.string() }))
        .optional(),
    }),
    'The food was not as described: issues says what to change',
  ),
  401: errorResponse('No key, or not a key of anyone'),
  409: errorResponse(
    'The user has not set up their keys yet, or the inbox is full until they open the app',
  ),
  429: errorResponse('Too many at once: wait a minute'),
}

export const dropApp = new OpenAPIHono<DropEnv>({
  // An assistant reads why, to put it right and send it again.
  defaultHook: (result, c) => {
    if (result.success) return
    return c.json(
      {
        error: 'Invalid request',
        issues: result.error.issues.slice(0, 20).map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      400,
    )
  },
})

dropApp.openAPIRegistry.registerComponent('securitySchemes', 'InboxKey', {
  type: 'http',
  scheme: 'bearer',
  description: 'The write-only key made in the app’s settings',
})

dropApp.use('/foods', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  const token = bearerToken(c.req.header('Authorization'))
  if (!token) return c.json({ error: 'Unauthorized' }, 401)
  // Before the key is looked up, so made-up keys cost the database little.
  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
  if (
    !(await c.env.AUTH_RATE_LIMITER.limit({ key: `inbox-ip:${ip}` })).success
  ) {
    c.header('Retry-After', '60')
    return c.json({ error: 'Too many requests' }, 429)
  }
  const row = await c.env.DB.prepare(
    `SELECT user_id FROM inbox_token WHERE token_hash = ?`,
  )
    .bind(await inboxTokenHash(token))
    .first<{ user_id: string }>()
  if (!row) return c.json({ error: 'Unauthorized' }, 401)
  const { success } = await c.env.AUTH_RATE_LIMITER.limit({
    key: `inbox:${row.user_id}`,
  })
  if (!success) {
    c.header('Retry-After', '60')
    return c.json({ error: 'Too many requests' }, 429)
  }
  c.set('dropUserId', row.user_id)
  return next()
})

dropApp.openapi(
  createRoute({
    method: 'post',
    path: '/foods',
    operationId: 'addFood',
    summary: 'Add a food or drink to the user’s usual foods',
    description:
      'Puts one food or drink the user eats again and again (their usual foods) in their inbox. It is added to their list the next time they open the app. Nothing can be read back. Values are for the quantity given; nutrients are as on the label, scaled to that quantity.',
    security: [{ InboxKey: [] }],
    request: body(foodFields),
    responses: {
      201: json(
        z.object({ ok: z.literal(true), id: z.string() }),
        'Put in the inbox: it is added when the user next opens the app',
      ),
      ...dropErrors,
    },
  }),
  async (c) => {
    const userId = c.get('dropUserId')
    const key = await currentKey(c.env.DB, userId)
    if (!key) return c.json({ error: 'Keys not set up' }, 409)
    const now = Date.now()
    const plain = JSON.stringify({
      type: 'food',
      food: c.req.valid('json'),
      at: now,
    })
    const sealed = await sealTo(
      new TextEncoder().encode(plain),
      fromBase64Url(key.receiving_public),
    )
    const id = crypto.randomUUID()
    // The count and the insert in one statement: two at once never pass
    // the limit together.
    const result = await c.env.DB.prepare(
      `INSERT INTO inbox_item (id, user_id, key_version, sealed, created_at)
      SELECT ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM inbox_item WHERE user_id = ?) < ?`,
    )
      .bind(
        id,
        userId,
        key.key_version,
        toBase64Url(sealed),
        now,
        userId,
        INBOX_LIMIT,
      )
      .run()
    if (!result.meta.changes) return c.json({ error: 'Inbox full' }, 409)
    return c.json({ ok: true as const, id }, 201)
  },
)

// Only the way in, for an assistant to import (a GPT's action): the rest of
// the API is the web app's.
dropApp.doc31('/openapi.json', (c) => ({
  openapi: '3.1.0',
  info: {
    title: 'shizuku86 home: usual foods inbox',
    version: '1.0.0',
    description:
      'Write-only: adds foods and drinks to the user’s usual foods. Nothing can be read.',
  },
  servers: [{ url: `${new URL(c.req.url).origin}/api/v1/drop` }],
}))
