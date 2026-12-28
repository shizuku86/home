import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { Context, Next } from 'hono'
import { currentKey } from '../keys/current-key'
import { body, errorResponse, json } from '../http/openapi-responses'
import type { ApiBindings } from '../bindings'
import { fromBase64Url, toBase64Url } from './base64url'
import { foodFields } from './food-fields'
import type { InboxKind } from './inbox-kinds'
import { bearerToken, inboxTokenHash } from './inbox-token'
import { dayOf, mealFields } from './meal-fields'
import { sealTo } from './seal-to'

// The inbox's way in (docs/food-inbox.md): an assistant such as a ChatGPT
// GPT puts a food or a meal in with the user's write-only key, and can do
// nothing else, not even read back what it put. The server seals what came to the
// user's receiving key at once and keeps only that.

type DropEnv = { Bindings: ApiBindings; Variables: { dropUserId: string } }

/** Foods and meals waiting for the user's devices, at most. */
export const INBOX_LIMIT = 200

const dropErrors = {
  400: json(
    z.object({
      error: z.string(),
      issues: z
        .array(z.object({ path: z.string(), message: z.string() }))
        .optional(),
    }),
    'What was sent was not as described: issues says what to change',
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

async function withKey(c: Context<DropEnv>, next: Next) {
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
}
dropApp.use('/foods', withKey)
dropApp.use('/meals', withKey)

/** Seals what came to the user's key and keeps it, unless full. */
async function putIn(
  c: Context<DropEnv>,
  item: { kind: InboxKind; at: number; body: Record<string, unknown> },
): Promise<{ id: string } | { error: string }> {
  const userId = c.get('dropUserId')
  const key = await currentKey(c.env.DB, userId)
  if (!key) return { error: 'Keys not set up' }
  const { kind, at } = item
  const sealed = await sealTo(
    new TextEncoder().encode(JSON.stringify({ type: kind, ...item.body, at })),
    fromBase64Url(key.receiving_public),
  )
  const id = crypto.randomUUID()
  // The count and the insert in one statement: two at once never pass
  // the limit together.
  const result = await c.env.DB.prepare(
    `INSERT INTO inbox_item (id, user_id, kind, key_version, sealed, created_at)
    SELECT ?, ?, ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM inbox_item WHERE user_id = ?) < ?`,
  )
    .bind(
      id,
      userId,
      kind,
      key.key_version,
      toBase64Url(sealed),
      at,
      userId,
      INBOX_LIMIT,
    )
    .run()
  return result.meta.changes ? { id } : { error: 'Inbox full' }
}

// A GPT's action takes a description of 300 characters at most.
dropApp.openapi(
  createRoute({
    method: 'post',
    path: '/foods',
    operationId: 'addFood',
    summary: 'Add a food or drink to the user’s usual foods',
    description:
      'Registers one food or drink the user has again and again. Not a record of having eaten it: that is addMeal. It is added when they next open the app; nothing can be read back. Nutrients and price are for the quantity given.',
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
    const put = await putIn(c, {
      kind: 'food',
      at: Date.now(),
      body: { food: c.req.valid('json') },
    })
    if ('error' in put) return c.json({ error: put.error }, 409)
    return c.json({ ok: true as const, id: put.id }, 201)
  },
)

dropApp.openapi(
  createRoute({
    method: 'post',
    path: '/meals',
    operationId: 'addMeal',
    summary: 'Record a meal the user ate',
    description:
      'Records one meal: what the user ate or drank, and on which day. One call for one meal, with all its foods. It is added when they next open the app; nothing can be read back. Send it once: a second call records a second meal.',
    security: [{ InboxKey: [] }],
    request: body(mealFields),
    responses: {
      201: json(
        z.object({
          ok: z.literal(true),
          id: z.string(),
          recordedOn: z
            .string()
            .openapi({ description: 'The day it is recorded for' }),
        }),
        'Put in the inbox: it is added when the user next opens the app',
      ),
      ...dropErrors,
    },
  }),
  async (c) => {
    const at = Date.now()
    const { date, daysAgo, ...meal } = c.req.valid('json')
    const recordedOn = dayOf({ date, daysAgo }, at)
    const put = await putIn(c, {
      kind: 'meal',
      at,
      body: { meal: { ...meal, recordedOn } },
    })
    if ('error' in put) return c.json({ error: put.error }, 409)
    return c.json({ ok: true as const, id: put.id, recordedOn }, 201)
  },
)

// Only the way in, for an assistant to import (a GPT's action): the rest of
// the API is the web app's.
dropApp.doc31('/openapi.json', (c) => ({
  openapi: '3.1.0',
  info: {
    title: 'shizuku86 home: foods and meals inbox',
    version: '1.1.0',
    description:
      'Write-only: records the user’s meals and adds to their usual foods. Nothing can be read.',
  },
  servers: [{ url: `${new URL(c.req.url).origin}/api/v1/drop` }],
}))
