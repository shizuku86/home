import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { itemsSealedState } from './items-sealed'

const instant = z.iso.datetime({ offset: true })
const itemFields = z
  .object({
    name: z.string().trim().min(1).max(300),
    category: z.string().trim().min(1).max(100).nullable(),
    notes: z.string().trim().max(5000).nullable(),
    startedAt: instant.nullable(),
    lifetimeDays: z.number().int().min(1).max(36500).nullable(),
    expiresAt: instant.nullable(),
    reminderLeadDays: z.number().int().min(0).max(36500),
    status: z.enum(['active', 'consumed', 'discarded']),
  })
  .strict()
export const itemInputSchema = itemFields.extend({
  category: itemFields.shape.category.default(null),
  notes: itemFields.shape.notes.default(null),
  startedAt: itemFields.shape.startedAt.default(null),
  lifetimeDays: itemFields.shape.lifetimeDays.default(null),
  expiresAt: itemFields.shape.expiresAt.default(null),
  reminderLeadDays: itemFields.shape.reminderLeadDays.default(0),
  status: itemFields.shape.status.default('active'),
})
const patchSchema = itemFields
  .partial()
  .refine((v) => Object.keys(v).length > 0)
type ItemInput = z.infer<typeof itemInputSchema>

export function reminderTime(input: ItemInput) {
  if (input.lifetimeDays !== null && input.startedAt === null) {
    throw new Error('lifetimeDays requires startedAt')
  }
  const deadlines = [
    input.expiresAt === null ? null : Date.parse(input.expiresAt),
    input.startedAt === null || input.lifetimeDays === null
      ? null
      : Date.parse(input.startedAt) + input.lifetimeDays * 86400000,
  ].filter((v): v is number => v !== null)
  return deadlines.length
    ? Math.min(...deadlines) - input.reminderLeadDays * 86400000
    : null
}

const itemSchema = itemInputSchema.extend({
  id: z.string(),
  remindAt: instant.nullable(),
  notifiedAt: instant.nullable(),
  createdAt: instant,
  updatedAt: instant,
})
type Row = {
  id: string
  name: string
  category: string | null
  notes: string | null
  started_at: number | null
  lifetime_days: number | null
  expires_at: number | null
  reminder_lead_days: number
  status: ItemInput['status']
  reminder_at: number | null
  notified_at: number | null
  created_at: number
  updated_at: number
}
const iso = (value: number | null) =>
  value === null ? null : new Date(value).toISOString()
function mapItem(row: Row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    notes: row.notes,
    startedAt: iso(row.started_at),
    lifetimeDays: row.lifetime_days,
    expiresAt: iso(row.expires_at),
    reminderLeadDays: row.reminder_lead_days,
    status: row.status,
    remindAt: iso(row.reminder_at),
    notifiedAt: iso(row.notified_at),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}
const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})
const errors = {
  400: json(z.object({ error: z.string() }), 'Invalid request'),
  401: json(z.object({ error: z.string() }), 'Unauthorized'),
  404: json(z.object({ error: z.string() }), 'Not found'),
  410: json(
    z.object({ error: z.string() }),
    'The items moved to encrypted storage',
  ),
}
const params = z.object({ id: z.string().min(1).max(100) })
export const itemsApp = new OpenAPIHono<{
  Bindings: AuthBindings
  Variables: { itemUserId: string }
}>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})
itemsApp.use('*', async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  c.set('itemUserId', session.user.id)
  return next()
})

itemsApp.openapi(
  createRoute({
    method: 'get',
    path: '/',
    request: {
      query: z.object({
        status: z.enum(['active', 'consumed', 'discarded']).optional(),
        due: z.enum(['true', 'false']).default('false'),
        limit: z.coerce.number().int().min(1).max(100).default(50),
        offset: z.coerce.number().int().min(0).max(1000000).default(0),
      }),
    },
    responses: {
      200: json(
        z.array(itemSchema),
        'Items; due=true returns unnotified active reminders due now',
      ),
      ...errors,
    },
  }),
  async (c) => {
    // Moved to encrypted storage (items-sealed.ts): a page left open from
    // before must not read or change the plaintext items.
    if (await itemsSealedState(c.env.DB, c.get('itemUserId')))
      return c.json({ error: 'The items are encrypted now' }, 410)
    const { status, due, limit, offset } = c.req.valid('query')
    const rows = await c.env.DB.prepare(
      `SELECT * FROM tracked_item WHERE user_id = ?
    AND (? IS NULL OR status = ?)
    AND (? = 'false' OR (status = 'active' AND reminder_at <= ? AND notified_at IS NULL))
    ORDER BY reminder_at IS NULL, reminder_at, id LIMIT ? OFFSET ?`,
    )
      .bind(
        c.get('itemUserId'),
        status ?? null,
        status ?? null,
        due,
        Date.now(),
        limit,
        offset,
      )
      .all<Row>()
    return c.json(rows.results.map(mapItem), 200)
  },
)

itemsApp.openapi(
  createRoute({
    method: 'post',
    path: '/',
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: itemInputSchema } },
      },
    },
    responses: { 201: json(itemSchema, 'Created'), ...errors },
  }),
  async (c) => {
    // Moved to encrypted storage (items-sealed.ts): a page left open from
    // before must not read or change the plaintext items.
    if (await itemsSealedState(c.env.DB, c.get('itemUserId')))
      return c.json({ error: 'The items are encrypted now' }, 410)
    const input = c.req.valid('json')
    let remindAt: number | null
    try {
      remindAt = reminderTime(input)
    } catch {
      return c.json({ error: 'lifetimeDays requires startedAt' }, 400)
    }
    const now = Date.now()
    let row: Row | null
    try {
      row = await c.env.DB.prepare(
        `INSERT INTO tracked_item
    (id, user_id, name, category, notes, started_at, lifetime_days, expires_at,
     reminder_lead_days, status, reminder_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
        .bind(
          crypto.randomUUID(),
          c.get('itemUserId'),
          input.name,
          input.category,
          input.notes,
          input.startedAt === null ? null : Date.parse(input.startedAt),
          input.lifetimeDays,
          input.expiresAt === null ? null : Date.parse(input.expiresAt),
          input.reminderLeadDays,
          input.status,
          remindAt,
          now,
          now,
        )
        .first<Row>()
    } catch (error) {
      // Moved meanwhile (migration 0043 refuses the row).
      if (String(error).includes('moved to encrypted storage'))
        return c.json({ error: 'The items are encrypted now' }, 410)
      throw error
    }
    if (!row) throw new Error('Created item could not be loaded')
    return c.json(mapItem(row), 201)
  },
)

itemsApp.openapi(
  createRoute({
    method: 'get',
    path: '/{id}',
    request: { params },
    responses: { 200: json(itemSchema, 'Item'), ...errors },
  }),
  async (c) => {
    // Moved to encrypted storage (items-sealed.ts): a page left open from
    // before must not read or change the plaintext items.
    if (await itemsSealedState(c.env.DB, c.get('itemUserId')))
      return c.json({ error: 'The items are encrypted now' }, 410)
    const row = await c.env.DB.prepare(
      'SELECT * FROM tracked_item WHERE id = ? AND user_id = ?',
    )
      .bind(c.req.valid('param').id, c.get('itemUserId'))
      .first<Row>()
    return row ? c.json(mapItem(row), 200) : c.json({ error: 'Not found' }, 404)
  },
)

itemsApp.openapi(
  createRoute({
    method: 'patch',
    path: '/{id}',
    request: {
      params,
      body: {
        required: true,
        content: { 'application/json': { schema: patchSchema } },
      },
    },
    responses: {
      200: json(
        itemSchema,
        'Updated; schedule changes reset notification acknowledgement',
      ),
      ...errors,
    },
  }),
  async (c) => {
    // Moved to encrypted storage (items-sealed.ts): a page left open from
    // before must not read or change the plaintext items.
    if (await itemsSealedState(c.env.DB, c.get('itemUserId')))
      return c.json({ error: 'The items are encrypted now' }, 410)
    const id = c.req.valid('param').id
    const userId = c.get('itemUserId')
    const old = await c.env.DB.prepare(
      'SELECT * FROM tracked_item WHERE id = ? AND user_id = ?',
    )
      .bind(id, userId)
      .first<Row>()
    if (!old) return c.json({ error: 'Not found' }, 404)
    const patch = c.req.valid('json')
    const input = { ...mapItem(old), ...patch }
    let remindAt: number | null
    try {
      remindAt = reminderTime(input)
    } catch {
      return c.json({ error: 'lifetimeDays requires startedAt' }, 400)
    }
    const reset = [
      'startedAt',
      'lifetimeDays',
      'expiresAt',
      'reminderLeadDays',
      'status',
    ].some((key) => key in patch)
    const row = await c.env.DB.prepare(
      `UPDATE tracked_item SET name = ?, category = ?, notes = ?,
    started_at = ?, lifetime_days = ?, expires_at = ?, reminder_lead_days = ?, status = ?,
    reminder_at = ?, notified_at = ?, updated_at = ? WHERE id = ? AND user_id = ? RETURNING *`,
    )
      .bind(
        input.name,
        input.category,
        input.notes,
        input.startedAt === null ? null : Date.parse(input.startedAt),
        input.lifetimeDays,
        input.expiresAt === null ? null : Date.parse(input.expiresAt),
        input.reminderLeadDays,
        input.status,
        remindAt,
        reset ? null : old.notified_at,
        Date.now(),
        id,
        userId,
      )
      .first<Row>()
    return row ? c.json(mapItem(row), 200) : c.json({ error: 'Not found' }, 404)
  },
)

itemsApp.openapi(
  createRoute({
    method: 'post',
    path: '/{id}/acknowledge',
    request: { params },
    responses: {
      200: json(itemSchema, 'Mark a due reminder as delivered; idempotent'),
      ...errors,
    },
  }),
  async (c) => {
    // Moved to encrypted storage (items-sealed.ts): a page left open from
    // before must not read or change the plaintext items.
    if (await itemsSealedState(c.env.DB, c.get('itemUserId')))
      return c.json({ error: 'The items are encrypted now' }, 410)
    const row = await c.env.DB.prepare(
      `UPDATE tracked_item SET notified_at = COALESCE(notified_at, ?), updated_at = ?
    WHERE id = ? AND user_id = ? AND status = 'active' AND reminder_at <= ? RETURNING *`,
    )
      .bind(
        Date.now(),
        Date.now(),
        c.req.valid('param').id,
        c.get('itemUserId'),
        Date.now(),
      )
      .first<Row>()
    return row
      ? c.json(mapItem(row), 200)
      : c.json({ error: 'Due item not found' }, 404)
  },
)

itemsApp.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    request: { params },
    responses: { 204: { description: 'Deleted' }, ...errors },
  }),
  async (c) => {
    // Moved to encrypted storage (items-sealed.ts): a page left open from
    // before must not read or change the plaintext items.
    if (await itemsSealedState(c.env.DB, c.get('itemUserId')))
      return c.json({ error: 'The items are encrypted now' }, 410)
    const result = await c.env.DB.prepare(
      'DELETE FROM tracked_item WHERE id = ? AND user_id = ?',
    )
      .bind(c.req.valid('param').id, c.get('itemUserId'))
      .run()
    return result.meta.changes > 0
      ? c.body(null, 204)
      : c.json({ error: 'Not found' }, 404)
  },
)
