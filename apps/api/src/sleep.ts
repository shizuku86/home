import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { movedInto, purgePlainSleep } from './plaintext-purge'

const absoluteTime = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value).toISOString())
  .refine((value) => /^\d{4}-/u.test(value), {
    message: 'UTC year must be between 0000 and 9999',
  })
const validTimes = (value: { sleptAt: string | null; wokeAt: string | null }) =>
  (value.sleptAt !== null || value.wokeAt !== null) &&
  (value.sleptAt === null ||
    value.wokeAt === null ||
    Date.parse(value.wokeAt) > Date.parse(value.sleptAt))
const optionalFields = z.object({
  sleptAt: absoluteTime.nullable().optional().default(null),
  wokeAt: absoluteTime.nullable().optional().default(null),
})
const requiredFields = z.object({
  sleptAt: absoluteTime.nullable(),
  wokeAt: absoluteTime.nullable(),
  /**
   * The `updatedAt` the change was made from: when the record changed
   * since, nothing is written and the answer is 409.
   */
  expectedUpdatedAt: z.iso.datetime().optional(),
})
const timeMessage = {
  message: 'At least one time is required and wake time must follow sleep time',
}
export const sleepInputSchema = optionalFields.refine(validTimes, timeMessage)
export const sleepPatchSchema = requiredFields.refine(validTimes, timeMessage)
const output = z.object({
  id: z.string(),
  sleptAt: z.string().nullable(),
  wokeAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
const error = {
  description: 'Request failed',
  content: { 'application/json': { schema: z.object({ error: z.string() }) } },
}
const errors = { 400: error, 401: error, 404: error, 409: error, 410: error }
const record = {
  description: 'Sleep record',
  content: { 'application/json': { schema: output } },
}
const params = z.object({ id: z.string().min(1) })
type Row = {
  id: string
  slept_at: string | null
  woke_at: string | null
  created_at: number
  updated_at: number
}
const mapRow = (row: Row) => ({
  id: row.id,
  sleptAt: row.slept_at,
  wokeAt: row.woke_at,
  createdAt: new Date(row.created_at).toISOString(),
  updatedAt: new Date(row.updated_at).toISOString(),
})
/** After a write that changed nothing: gone, or changed since seen. */
async function exists(db: D1Database, id: string, userId: string) {
  const row = await db
    .prepare('SELECT 1 FROM sleep_record WHERE id = ? AND user_id = ?')
    .bind(id, userId)
    .first()
  return row !== null
}
type SleepEnv = { Bindings: AuthBindings; Variables: { userId: string } }
export const sleepApp = new OpenAPIHono<SleepEnv>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})
sleepApp.use('*', async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  // A request may name the user it is for (the followers sync does): it
  // is refused if someone else signed in meanwhile.
  const expected = c.req.header('X-Expected-User')
  if (expected !== undefined && expected !== session.user.id)
    return c.json({ error: 'The signed-in user changed' }, 409)
  c.set('userId', session.user.id)
  await next()
})

async function sealedState(db: D1Database, userId: string) {
  // `all` and the column's type, so a missing row is told apart for sure.
  const rows = await db
    .prepare('SELECT audience_id FROM sleep_sealed WHERE user_id = ?')
    .bind(userId)
    .all<{ audience_id: string }>()
  const row = rows.results.find((r) => typeof r.audience_id === 'string')
  return row ? { audienceId: row.audience_id } : undefined
}

/**
 * Once the records are encrypted (docs/e2ee-design.md stage 6), a page left
 * open from before must not read or change the plaintext ones: 410. The
 * move's own record stays, and so does reading the settings: the browser
 * copies them into encrypted storage (docs/e2ee-design.md 5.1.6), then
 * deletes them here.
 */
async function refuseSealed(c: Context<SleepEnv>) {
  return (await sealedState(c.env.DB, c.get('userId')))
    ? c.json({ error: 'The sleep records are encrypted now' }, 410)
    : undefined
}

/**
 * What the move read: the number of records, the latest change, and the
 * revision, which every change to the records raises in its own
 * transaction (migration 0041): a record added, changed or removed
 * meanwhile, even within the same millisecond, changes it.
 */
async function recordsState(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(MAX(updated_at), 0) AS latest,
         COALESCE((SELECT revision FROM sleep_revision WHERE user_id = ?1), 0)
           AS revision
       FROM sleep_record WHERE user_id = ?1`,
    )
    .bind(userId)
    .first<{ count: number; latest: number; revision: number }>()
  return {
    count: row?.count ?? 0,
    latest: row?.latest ?? 0,
    revision: row?.revision ?? 0,
  }
}

const audienceIdSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

// Before `/{id}`, which would take `sealed` for an id.
sleepApp.openapi(
  createRoute({
    method: 'get',
    path: '/sealed',
    responses: {
      200: {
        description: 'Whether the sleep records are encrypted now',
        content: {
          'application/json': {
            schema: z.object({
              sealed: z.boolean(),
              /** The audience the records went to, once sealed. */
              audienceId: z.string().nullable(),
              /** What the move reads now, to send back (POST). */
              count: z.number(),
              latest: z.number(),
              revision: z.number(),
            }),
          },
        },
      },
      ...errors,
    },
  }),
  async (c) => {
    const userId = c.get('userId')
    const [sealed, state] = await Promise.all([
      sealedState(c.env.DB, userId),
      recordsState(c.env.DB, userId),
    ])
    c.header('Cache-Control', 'no-store')
    return c.json(
      { sealed: !!sealed, audienceId: sealed?.audienceId ?? null, ...state },
      200,
    )
  },
)
sleepApp.openapi(
  createRoute({
    method: 'post',
    path: '/sealed',
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: z
              .object({
                audienceId: audienceIdSchema,
                /** GET /sealed's `count` and `latest`, read before the move. */
                count: z.number().int().min(0),
                latest: z.number().int().min(0),
                /** GET /sealed's `revision`: the move records itself only
                 * if no change was made since. */
                revision: z.number().int().min(0),
              })
              .strict(),
          },
        },
      },
    },
    responses: {
      204: {
        description:
          'The records are encrypted now: the plaintext records API refuses this user from here on',
      },
      ...errors,
    },
  }),
  async (c) => {
    const userId = c.get('userId')
    // The move names the user it was prepared for (as in keys.ts).
    if (c.req.header('X-Expected-User') !== userId)
      return c.json({ error: 'Invalid request' }, 400)
    const { audienceId, count, latest, revision } = c.req.valid('json')
    // Only over the records the move read: one added or changed meanwhile
    // (another tab, another device) must not be left behind in plaintext.
    // The plaintext records go in the same batch, once the move is recorded.
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO sleep_sealed (user_id, audience_id, sealed_at)
       SELECT ?1, ?2, ?3 WHERE
         (SELECT COUNT(*) FROM sleep_record WHERE user_id = ?1) = ?4
         AND (SELECT COALESCE(MAX(updated_at), 0) FROM sleep_record
           WHERE user_id = ?1) = ?5
         AND COALESCE((SELECT revision FROM sleep_revision
           WHERE user_id = ?1), 0) = ?6
         AND ${movedInto('sleep_record', 6)}
       ON CONFLICT(user_id) DO NOTHING`,
      ).bind(userId, audienceId, Date.now(), count, latest, revision),
      ...purgePlainSleep(c.env.DB, userId, audienceId),
    ])
    const sealed = await sealedState(c.env.DB, userId)
    if (sealed?.audienceId !== audienceId)
      return c.json({ error: 'The records changed; move them again' }, 409)
    return c.body(null, 204)
  },
)
const settingsSchema = z.object({
  /** The local hour a sleep day begins: 5 means 05:00 to 04:59. */
  dayStartHour: z.number().int().min(0).max(23),
  /** Ask for the day's record until there is one. */
  prompt: z.boolean(),
  /** After おやすみ, nothing else can be used until おはよう. */
  bedtimeLock: z.boolean(),
})
const defaultSettings = { dayStartHour: 5, prompt: true, bedtimeLock: false }
const settingsBody = {
  description: 'Sleep settings',
  content: { 'application/json': { schema: settingsSchema } },
}
// Before `/{id}`, which would take `settings` for an id.
sleepApp.openapi(
  createRoute({
    method: 'get',
    path: '/settings',
    responses: { 200: settingsBody, ...errors },
  }),
  async (c) => {
    const row = await c.env.DB.prepare(
      'SELECT day_start_hour, prompt, bedtime_lock FROM sleep_setting WHERE user_id = ?',
    )
      .bind(c.get('userId'))
      .first<{ day_start_hour: number; prompt: number; bedtime_lock: number }>()
    return c.json(
      row
        ? {
            dayStartHour: row.day_start_hour,
            prompt: row.prompt === 1,
            bedtimeLock: row.bedtime_lock === 1,
          }
        : defaultSettings,
      200,
    )
  },
)
sleepApp.openapi(
  createRoute({
    method: 'put',
    path: '/settings',
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: settingsSchema } },
      },
    },
    responses: { 200: settingsBody, ...errors },
  }),
  async (c) => {
    // Kept encrypted once the records are (the browser answers them).
    const refused = await refuseSealed(c)
    if (refused) return refused
    const data = c.req.valid('json')
    await c.env.DB.prepare(
      'INSERT INTO sleep_setting (user_id, day_start_hour, prompt, bedtime_lock, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET day_start_hour = excluded.day_start_hour, prompt = excluded.prompt, bedtime_lock = excluded.bedtime_lock, updated_at = excluded.updated_at',
    )
      .bind(
        c.get('userId'),
        data.dayStartHour,
        data.prompt ? 1 : 0,
        data.bedtimeLock ? 1 : 0,
        Date.now(),
      )
      .run()
    return c.json(data, 200)
  },
)
sleepApp.openapi(
  createRoute({
    method: 'delete',
    path: '/settings',
    responses: {
      204: { description: 'Deleted (the defaults are answered after)' },
      ...errors,
    },
  }),
  async (c) => {
    // Sent by the browser once it keeps the settings encrypted, naming the
    // user it copied them for.
    if (c.req.header('X-Expected-User') === undefined)
      return c.json({ error: 'Invalid request' }, 400)
    await c.env.DB.prepare('DELETE FROM sleep_setting WHERE user_id = ?')
      .bind(c.get('userId'))
      .run()
    return c.body(null, 204)
  },
)
sleepApp.openapi(
  createRoute({
    method: 'get',
    path: '/',
    request: {
      query: z.object({
        limit: z.coerce.number().int().min(1).max(100).default(50),
        offset: z.coerce.number().int().min(0).max(1000000).default(0),
      }),
    },
    responses: {
      200: {
        description: 'Sleep records',
        content: { 'application/json': { schema: z.array(output) } },
      },
      ...errors,
    },
  }),
  async (c) => {
    const gone = await refuseSealed(c)
    if (gone) return gone
    const { limit, offset } = c.req.valid('query')
    const rows = await c.env.DB.prepare(
      'SELECT * FROM sleep_record WHERE user_id = ? ORDER BY COALESCE(woke_at, slept_at) DESC, created_at DESC, id DESC LIMIT ? OFFSET ?',
    )
      .bind(c.get('userId'), limit, offset)
      .all<Row>()
    return c.json(rows.results.map(mapRow), 200)
  },
)
sleepApp.openapi(
  createRoute({
    method: 'post',
    path: '/',
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: sleepInputSchema } },
      },
    },
    responses: { 201: record, ...errors },
  }),
  async (c) => {
    const gone = await refuseSealed(c)
    if (gone) return gone
    const data = c.req.valid('json'),
      id = crypto.randomUUID(),
      now = Date.now()
    await c.env.DB.prepare(
      'INSERT INTO sleep_record (id, user_id, slept_at, woke_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(id, c.get('userId'), data.sleptAt, data.wokeAt, now, now)
      .run()
    return c.json(
      mapRow({
        id,
        slept_at: data.sleptAt,
        woke_at: data.wokeAt,
        created_at: now,
        updated_at: now,
      }),
      201,
    )
  },
)
const day = 24 * 3_600_000
const wakeOutput = z.object({
  /** `completed`: the night it ended; `created`: a waking time alone. */
  kind: z.enum(['completed', 'created']),
  record: output,
})
const wakeBody = {
  description: 'What おはよう recorded',
  content: { 'application/json': { schema: wakeOutput } },
}
/**
 * おはよう: ends the latest night of the past day still without a waking
 * time, unless something was recorded after it; otherwise records the
 * waking time alone. Decided here, so a page that has not seen the
 * night yet still ends it.
 */
sleepApp.openapi(
  createRoute({
    method: 'post',
    path: '/wake',
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: z.object({ wokeAt: absoluteTime }) },
        },
      },
    },
    responses: { 200: wakeBody, 201: wakeBody, ...errors },
  }),
  async (c) => {
    const gone = await refuseSealed(c)
    if (gone) return gone
    const { wokeAt } = c.req.valid('json'),
      userId = c.get('userId'),
      now = Date.now(),
      since = new Date(Date.parse(wokeAt) - day).toISOString()
    const id = crypto.randomUUID()
    // One transaction: the night is ended, or else (`changes() = 0`) the
    // waking time is recorded alone; an おやすみ cannot come in between.
    const [ended, alone] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE sleep_record SET woke_at = ?, updated_at = MAX(?, updated_at + 1)
         WHERE woke_at IS NULL AND id = (
           SELECT s.id FROM sleep_record s
           WHERE s.user_id = ? AND s.woke_at IS NULL AND s.slept_at IS NOT NULL
             AND s.slept_at < ? AND s.slept_at > ?
             -- Nothing recorded after the night began, at any time.
             AND NOT EXISTS (
               SELECT 1 FROM sleep_record r
               WHERE r.user_id = s.user_id AND r.id <> s.id
                 AND COALESCE(r.woke_at, r.slept_at) > s.slept_at
             )
           ORDER BY s.slept_at DESC LIMIT 1
         )
         RETURNING *`,
      ).bind(wokeAt, now, userId, wokeAt, since),
      c.env.DB.prepare(
        `INSERT INTO sleep_record (id, user_id, slept_at, woke_at, created_at, updated_at)
         SELECT ?, ?, NULL, ?, ?, ? WHERE changes() = 0
         RETURNING *`,
      ).bind(id, userId, wokeAt, now, now),
    ])
    const night = (ended.results as Row[])[0] as Row | undefined
    if (night)
      return c.json({ kind: 'completed' as const, record: mapRow(night) }, 200)
    const created = (alone.results as Row[])[0] as Row | undefined
    if (!created) return c.json({ error: 'Changed' }, 409)
    return c.json({ kind: 'created' as const, record: mapRow(created) }, 201)
  },
)
/**
 * Puts a waking time recorded on its own into the night before it: the
 * night gets the time and the separate record goes, both or neither.
 */
sleepApp.openapi(
  createRoute({
    method: 'post',
    path: '/merge',
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: z.object({
              nightId: z.string().min(1),
              wakeId: z.string().min(1),
            }),
          },
        },
      },
    },
    responses: { 200: record, ...errors },
  }),
  async (c) => {
    const gone = await refuseSealed(c)
    if (gone) return gone
    const { nightId, wakeId } = c.req.valid('json'),
      userId = c.get('userId')
    const rows = await c.env.DB.prepare(
      'SELECT * FROM sleep_record WHERE user_id = ? AND id IN (?, ?)',
    )
      .bind(userId, nightId, wakeId)
      .all<Row>()
    const night = rows.results.find((r) => r.id === nightId),
      wake = rows.results.find((r) => r.id === wakeId)
    if (!night || !wake || nightId === wakeId)
      return c.json({ error: 'Not found' }, 404)
    if (
      !night.slept_at ||
      night.woke_at ||
      !wake.woke_at ||
      wake.slept_at ||
      !(wake.woke_at > night.slept_at) ||
      Date.parse(wake.woke_at) - Date.parse(night.slept_at) >= day
    )
      return c.json({ error: 'These records are not one night' }, 400)
    const [updated] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE sleep_record SET woke_at = ?, updated_at = MAX(?, updated_at + 1)
         WHERE id = ? AND user_id = ? AND woke_at IS NULL AND updated_at = ?
           AND EXISTS (
             SELECT 1 FROM sleep_record
             WHERE id = ? AND user_id = ? AND updated_at = ?
               AND slept_at IS NULL AND woke_at = ?
           )
           -- One night: nothing else recorded between the two times.
           AND NOT EXISTS (
             SELECT 1 FROM sleep_record r
             WHERE r.user_id = ? AND r.id NOT IN (?, ?)
               AND ((r.slept_at > ? AND r.slept_at < ?)
                 OR (r.woke_at > ? AND r.woke_at < ?))
           )
         RETURNING *`,
      ).bind(
        wake.woke_at,
        Date.now(),
        nightId,
        userId,
        night.updated_at,
        wakeId,
        userId,
        wake.updated_at,
        wake.woke_at,
        userId,
        nightId,
        wakeId,
        night.slept_at,
        wake.woke_at,
        night.slept_at,
        wake.woke_at,
      ),
      // Only once the night has the time, in the same transaction.
      c.env.DB.prepare(
        `DELETE FROM sleep_record WHERE id = ? AND user_id = ? AND updated_at = ?
           AND EXISTS (
             SELECT 1 FROM sleep_record WHERE id = ? AND user_id = ? AND woke_at = ?
           )`,
      ).bind(wakeId, userId, wake.updated_at, nightId, userId, wake.woke_at),
    ])
    const merged = (updated.results as Row[])[0] as Row | undefined
    return merged
      ? c.json(mapRow(merged), 200)
      : c.json({ error: 'Changed' }, 409)
  },
)
sleepApp.openapi(
  createRoute({
    method: 'get',
    path: '/{id}',
    request: { params },
    responses: { 200: record, ...errors },
  }),
  async (c) => {
    const gone = await refuseSealed(c)
    if (gone) return gone
    const row = await c.env.DB.prepare(
      'SELECT * FROM sleep_record WHERE id = ? AND user_id = ?',
    )
      .bind(c.req.valid('param').id, c.get('userId'))
      .first<Row>()
    return row ? c.json(mapRow(row), 200) : c.json({ error: 'Not found' }, 404)
  },
)
sleepApp.openapi(
  createRoute({
    method: 'patch',
    path: '/{id}',
    request: {
      params,
      body: {
        required: true,
        content: { 'application/json': { schema: sleepPatchSchema } },
      },
    },
    responses: { 200: record, ...errors },
  }),
  async (c) => {
    const gone = await refuseSealed(c)
    if (gone) return gone
    const data = c.req.valid('json'),
      id = c.req.valid('param').id,
      userId = c.get('userId')
    const expected = data.expectedUpdatedAt
      ? Date.parse(data.expectedUpdatedAt)
      : null
    // Always later than before, so a change in the same millisecond still
    // tells an older view apart. The answer is the row this write left,
    // not one a later write made.
    const row = await c.env.DB.prepare(
      'UPDATE sleep_record SET slept_at = ?, woke_at = ?, updated_at = MAX(?, updated_at + 1) WHERE id = ? AND user_id = ? AND (? IS NULL OR updated_at = ?) RETURNING *',
    )
      .bind(
        data.sleptAt,
        data.wokeAt,
        Date.now(),
        id,
        userId,
        expected,
        expected,
      )
      .first<Row>()
    if (row) return c.json(mapRow(row), 200)
    return (await exists(c.env.DB, id, userId))
      ? c.json({ error: 'Changed' }, 409)
      : c.json({ error: 'Not found' }, 404)
  },
)
sleepApp.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    request: {
      params,
      // As for PATCH: only the record as it was when last seen.
      query: z.object({ expectedUpdatedAt: z.iso.datetime().optional() }),
    },
    responses: { 204: { description: 'Deleted' }, ...errors },
  }),
  async (c) => {
    const gone = await refuseSealed(c)
    if (gone) return gone
    const id = c.req.valid('param').id,
      userId = c.get('userId'),
      given = c.req.valid('query').expectedUpdatedAt,
      expected = given ? Date.parse(given) : null
    const result = await c.env.DB.prepare(
      'DELETE FROM sleep_record WHERE id = ? AND user_id = ? AND (? IS NULL OR updated_at = ?)',
    )
      .bind(id, userId, expected, expected)
      .run()
    if (result.meta.changes) return c.body(null, 204)
    return (await exists(c.env.DB, id, userId))
      ? c.json({ error: 'Changed' }, 409)
      : c.json({ error: 'Not found' }, 404)
  },
)
