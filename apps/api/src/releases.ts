import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'

import { normalizeBookText } from '../../shared/book-metadata'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { checkReleases, syncAutoWatches } from './release-watch'

const errorSchema = z.object({ error: z.string() })
const kindSchema = z.enum(['series', 'author', 'keyword'])
const statusSchema = z.enum(['new', 'seen', 'dismissed'])

const releaseSchema = z.object({
  id: z.string(),
  isbn13: z.string(),
  title: z.string(),
  authors: z.string().nullable(),
  publisher: z.string().nullable(),
  publishedDate: z.string().nullable(),
  coverImageUrl: z.string().nullable(),
  status: statusSchema,
  watch: z
    .object({ id: z.string(), kind: kindSchema, query: z.string() })
    .nullable(),
  foundAt: z.string(),
})

const watchSchema = z.object({
  id: z.string(),
  kind: kindSchema,
  query: z.string(),
  origin: z.enum(['auto', 'manual']),
  enabled: z.boolean(),
  lastCheckedAt: z.string().nullable(),
})

type ReleaseRow = {
  id: string
  isbn13: string
  title: string
  authors: string | null
  publisher: string | null
  published_date: string | null
  cover_image_url: string | null
  status: 'new' | 'seen' | 'dismissed'
  created_at: number
  watch_id: string | null
  watch_kind: 'series' | 'author' | 'keyword' | null
  watch_query: string | null
}

type WatchRow = {
  id: string
  kind: 'series' | 'author' | 'keyword'
  query: string
  origin: 'auto' | 'manual'
  enabled: number
  last_checked_at: number | null
}

async function getUserId(headers: Headers, env: AuthBindings) {
  const session = await createAuth(env).api.getSession({ headers })
  return session?.user.id
}

function mapWatch(row: WatchRow) {
  return {
    id: row.id,
    kind: row.kind,
    query: row.query,
    origin: row.origin,
    enabled: row.enabled === 1,
    lastCheckedAt: row.last_checked_at
      ? new Date(row.last_checked_at).toISOString()
      : null,
  }
}

export const releasesApp = new OpenAPIHono<{ Bindings: AuthBindings }>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})

const unauthorized = {
  401: {
    content: { 'application/json': { schema: errorSchema } },
    description: 'Unauthorized',
  },
}
const notFound = {
  404: {
    content: { 'application/json': { schema: errorSchema } },
    description: 'Not found',
  },
}

const listRoute = createRoute({
  method: 'get',
  path: '/',
  request: {
    query: z.object({ status: z.enum(['new', 'all']).default('new') }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            items: z.array(releaseSchema),
            unreadCount: z.number().int(),
          }),
        },
      },
      description: 'Found new and upcoming releases, newest first',
    },
    ...unauthorized,
  },
})

releasesApp.openapi(listRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const { status } = c.req.valid('query')
  // Books registered after they were found drop out of the list.
  const notOwned = `NOT EXISTS (SELECT 1 FROM book b
                    WHERE b.user_id = r.user_id AND b.isbn13 = r.isbn13)`
  const [rows, unread] = await Promise.all([
    c.env.DB.prepare(
      `SELECT r.id, r.isbn13, r.title, r.authors, r.publisher, r.published_date,
              r.cover_image_url, r.status, r.created_at, r.watch_id,
              w.kind AS watch_kind, w.query AS watch_query
       FROM release_item r
       LEFT JOIN release_watch w ON w.id = r.watch_id
       WHERE r.user_id = ? AND ${notOwned}
         AND (? = 'all' AND r.status != 'dismissed' OR r.status = 'new')
       ORDER BY COALESCE(r.published_date, '') DESC, r.created_at DESC
       LIMIT 200`,
    )
      .bind(userId, status)
      .all<ReleaseRow>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM release_item r
       WHERE r.user_id = ? AND r.status = 'new' AND ${notOwned}`,
    )
      .bind(userId)
      .first<{ count: number }>(),
  ])
  return c.json(
    {
      items: rows.results.map((row) => ({
        id: row.id,
        isbn13: row.isbn13,
        title: row.title,
        authors: row.authors,
        publisher: row.publisher,
        publishedDate: row.published_date,
        coverImageUrl: row.cover_image_url,
        status: row.status,
        watch:
          row.watch_id && row.watch_kind && row.watch_query
            ? { id: row.watch_id, kind: row.watch_kind, query: row.watch_query }
            : null,
        foundAt: new Date(row.created_at).toISOString(),
      })),
      unreadCount: unread?.count ?? 0,
    },
    200,
  )
})

const updateItemRoute = createRoute({
  method: 'patch',
  path: '/items/{id}',
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        'application/json': { schema: z.object({ status: statusSchema }) },
      },
    },
  },
  responses: {
    204: { description: 'Updated' },
    ...unauthorized,
    ...notFound,
  },
})

releasesApp.openapi(updateItemRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const result = await c.env.DB.prepare(
    'UPDATE release_item SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?',
  )
    .bind(
      c.req.valid('json').status,
      Date.now(),
      c.req.valid('param').id,
      userId,
    )
    .run()
  return result.meta.changes > 0
    ? c.body(null, 204)
    : c.json({ error: 'Not found' }, 404)
})

const markAllSeenRoute = createRoute({
  method: 'post',
  path: '/seen',
  responses: {
    204: { description: 'All new releases marked as seen' },
    ...unauthorized,
  },
})

releasesApp.openapi(markAllSeenRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  await c.env.DB.prepare(
    `UPDATE release_item SET status = 'seen', updated_at = ?
     WHERE user_id = ? AND status = 'new'`,
  )
    .bind(Date.now(), userId)
    .run()
  return c.body(null, 204)
})

const checkRoute = createRoute({
  method: 'post',
  path: '/check',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ added: z.number().int(), enabled: z.boolean() }),
        },
      },
      description:
        'Checked the least recently checked watches now. `enabled` is false when no Google Books key is configured.',
    },
    ...unauthorized,
    429: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.enum(['cooldown', 'exhausted', 'busy']),
            retryAfterSeconds: z.number().int(),
          }),
        },
      },
      description:
        'Checked too recently, today’s search budget is used up, or another check is running',
    },
  },
})

releasesApp.openapi(checkRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const result = await checkReleases(c.env, userId, { manual: true })
  if (result.status === 'disabled')
    return c.json({ added: 0, enabled: false }, 200)
  if (result.status === 'checked')
    return c.json({ added: result.added, enabled: true }, 200)
  const retryAfterSeconds =
    result.status === 'cooldown'
      ? result.retryAfterSeconds
      : result.status === 'exhausted'
        ? 3600
        : 10
  c.header('Retry-After', String(retryAfterSeconds))
  return c.json({ error: result.status, retryAfterSeconds }, 429)
})

const listWatchesRoute = createRoute({
  method: 'get',
  path: '/watches',
  responses: {
    200: {
      content: { 'application/json': { schema: z.array(watchSchema) } },
      description: 'Watches, including ones created from the library',
    },
    ...unauthorized,
  },
})

releasesApp.openapi(listWatchesRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  await syncAutoWatches(c.env.DB, userId)
  const rows = await c.env.DB.prepare(
    `SELECT id, kind, query, origin, enabled, last_checked_at
     FROM release_watch WHERE user_id = ?
     ORDER BY kind, query`,
  )
    .bind(userId)
    .all<WatchRow>()
  return c.json(rows.results.map(mapWatch), 200)
})

const createWatchRoute = createRoute({
  method: 'post',
  path: '/watches',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            kind: kindSchema,
            query: z.string().trim().min(1).max(100),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: watchSchema } },
      description: 'Created, or re-enabled when it already existed',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Invalid request',
    },
    ...unauthorized,
  },
})

releasesApp.openapi(createWatchRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const input = c.req.valid('json')
  const query = normalizeBookText(input.query)
  if (!query) return c.json({ error: 'Invalid request' }, 400)
  const now = Date.now()
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO release_watch
       (id, user_id, kind, query, origin, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', 1, ?, ?)`,
    ).bind(crypto.randomUUID(), userId, input.kind, query, now, now),
    c.env.DB.prepare(
      `UPDATE release_watch SET enabled = 1, updated_at = ?
       WHERE user_id = ? AND kind = ? AND query = ?`,
    ).bind(now, userId, input.kind, query),
  ])
  const row = await c.env.DB.prepare(
    `SELECT id, kind, query, origin, enabled, last_checked_at
     FROM release_watch WHERE user_id = ? AND kind = ? AND query = ?`,
  )
    .bind(userId, input.kind, query)
    .first<WatchRow>()
  if (!row) throw new Error('Created watch could not be loaded')
  return c.json(mapWatch(row), 201)
})

const updateWatchRoute = createRoute({
  method: 'patch',
  path: '/watches/{id}',
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        'application/json': { schema: z.object({ enabled: z.boolean() }) },
      },
    },
  },
  responses: { 204: { description: 'Updated' }, ...unauthorized, ...notFound },
})

releasesApp.openapi(updateWatchRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const result = await c.env.DB.prepare(
    'UPDATE release_watch SET enabled = ?, updated_at = ? WHERE id = ? AND user_id = ?',
  )
    .bind(
      c.req.valid('json').enabled ? 1 : 0,
      Date.now(),
      c.req.valid('param').id,
      userId,
    )
    .run()
  return result.meta.changes > 0
    ? c.body(null, 204)
    : c.json({ error: 'Not found' }, 404)
})

const deleteWatchRoute = createRoute({
  method: 'delete',
  path: '/watches/{id}',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    204: { description: 'Deleted' },
    ...unauthorized,
    ...notFound,
  },
})

// Only manual watches are deleted; an auto watch would be recreated from the
// library, so it is turned off instead (PATCH enabled: false).
releasesApp.openapi(deleteWatchRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const result = await c.env.DB.prepare(
    `DELETE FROM release_watch
     WHERE id = ? AND user_id = ? AND origin = 'manual'`,
  )
    .bind(c.req.valid('param').id, userId)
    .run()
  return result.meta.changes > 0
    ? c.body(null, 204)
    : c.json({ error: 'Not found' }, 404)
})
