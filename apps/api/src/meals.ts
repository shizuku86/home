import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { createAuth } from './auth'
import { foodSealedState } from './food-sealed'
import {
  apiOrigin,
  photoUrl,
  photosOf,
  recordPhotoRoutes,
} from './record-photos'
import type { PhotoBindings } from './record-photos'

const money = z.number().int().min(0).max(100_000_000)
export const mealInputSchema = z.object({
  content: z.string().trim().min(1).max(5000),
  amount: money,
  recordedOn: z.iso.date(),
})
export const cookingInputSchema = z.object({
  content: z.string().trim().min(1).max(5000),
  recipe: z.string().trim().min(1).max(20000),
  amount: money,
  timesEaten: z.number().int().min(0).max(100000),
  recordedOn: z.iso.date(),
})
const errorSchema = z.object({ error: z.string() })
const errors = {
  400: {
    description: 'Invalid request',
    content: { 'application/json': { schema: errorSchema } },
  },
  401: {
    description: 'Unauthorized',
    content: { 'application/json': { schema: errorSchema } },
  },
  404: {
    description: 'Not found',
    content: { 'application/json': { schema: errorSchema } },
  },
  410: {
    description: 'The records moved to encrypted storage',
    content: { 'application/json': { schema: errorSchema } },
  },
}
export function costPerMeal(amount: number, timesEaten: number) {
  return timesEaten === 0 ? null : amount / timesEaten
}
type Row = {
  id: string
  content: string
  amount: number
  recorded_on: string
  recipe?: string
  times_eaten?: number
  created_at: number
  updated_at: number
}
function mapRow(row: Row, cooking: boolean, photos: string[], origin: string) {
  return {
    id: row.id,
    photos: photos.map((id) => ({ id, url: photoUrl(origin, id) })),
    content: row.content,
    amount: row.amount,
    recordedOn: row.recorded_on,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    ...(cooking
      ? {
          recipe: row.recipe!,
          timesEaten: row.times_eaten!,
          costPerMeal: costPerMeal(row.amount, row.times_eaten!),
        }
      : {}),
  }
}
function recordApp(cooking: boolean) {
  const app = new OpenAPIHono<{
    Bindings: PhotoBindings
    Variables: { userId: string }
  }>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ error: 'Invalid request' }, 400)
    },
  })
  app.use('*', async (c, next) => {
    const session = await createAuth(c.env).api.getSession({
      headers: c.req.raw.headers,
    })
    if (!session) return c.json({ error: 'Unauthorized' }, 401)
    c.set('userId', session.user.id)
    await next()
  })
  const table = cooking ? 'cooking_record' : 'meal_record'
  const kind = cooking ? 'cooking' : 'meal'
  // Photos are added and removed on their own routes (record-photos.ts).
  app.route('/', recordPhotoRoutes(kind, table))
  const photosFor = async (env: PhotoBindings, userId: string, rows: Row[]) =>
    photosOf(
      env.DB,
      userId,
      kind,
      rows.map((row) => row.id),
    )
  const input = cooking ? cookingInputSchema : mealInputSchema
  const output = input.extend({
    id: z.string(),
    photos: z.array(z.object({ id: z.string(), url: z.string() })),
    createdAt: z.string(),
    updatedAt: z.string(),
    ...(cooking ? { costPerMeal: z.number().nullable() } : {}),
  })
  const json = {
    content: { 'application/json': { schema: output } },
    description: 'Record',
  }
  const params = z.object({ id: z.string().min(1) })
  app.openapi(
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
          description: 'Records',
          content: { 'application/json': { schema: z.array(output) } },
        },
        ...errors,
      },
    }),
    async (c) => {
      if (await foodSealedState(c.env.DB, c.get('userId')))
        return c.json({ error: 'The records are encrypted now' }, 410)
      const { limit, offset } = c.req.valid('query')
      const rows = await c.env.DB.prepare(
        `SELECT * FROM ${table} WHERE user_id = ? ORDER BY recorded_on DESC, created_at DESC, id DESC LIMIT ? OFFSET ?`,
      )
        .bind(c.get('userId'), limit, offset)
        .all<Row>()
      const photos = await photosFor(c.env, c.get('userId'), rows.results)
      const origin = apiOrigin(c.env)
      return c.json(
        rows.results.map((row) =>
          mapRow(row, cooking, photos.get(row.id) ?? [], origin),
        ),
        200,
      )
    },
  )
  app.openapi(
    createRoute({
      method: 'post',
      path: '/',
      request: {
        body: {
          required: true,
          content: { 'application/json': { schema: input } },
        },
      },
      responses: { 201: json, ...errors },
    }),
    async (c) => {
      if (await foodSealedState(c.env.DB, c.get('userId')))
        return c.json({ error: 'The records are encrypted now' }, 410)
      const data = c.req.valid('json') as z.infer<typeof cookingInputSchema>
      const id = crypto.randomUUID(),
        now = Date.now()
      const extra = 'recipe' in data ? [data.recipe, data.timesEaten] : []
      await c.env.DB.prepare(
        `INSERT INTO ${table} (id, user_id, content, amount, recorded_on, created_at, updated_at${cooking ? ', recipe, times_eaten' : ''}) VALUES (?, ?, ?, ?, ?, ?, ?${cooking ? ', ?, ?' : ''})`,
      )
        .bind(
          id,
          c.get('userId'),
          data.content,
          data.amount,
          data.recordedOn,
          now,
          now,
          ...extra,
        )
        .run()
      return c.json(
        mapRow(
          {
            id,
            content: data.content,
            amount: data.amount,
            recorded_on: data.recordedOn,
            created_at: now,
            updated_at: now,
            ...('recipe' in data
              ? { recipe: data.recipe, times_eaten: data.timesEaten }
              : {}),
          },
          cooking,
          [],
          apiOrigin(c.env),
        ),
        201,
      )
    },
  )
  app.openapi(
    createRoute({
      method: 'get',
      path: '/{id}',
      request: { params },
      responses: { 200: json, ...errors },
    }),
    async (c) => {
      if (await foodSealedState(c.env.DB, c.get('userId')))
        return c.json({ error: 'The records are encrypted now' }, 410)
      const row = await c.env.DB.prepare(
        `SELECT * FROM ${table} WHERE id = ? AND user_id = ?`,
      )
        .bind(c.req.valid('param').id, c.get('userId'))
        .first<Row>()
      if (!row) return c.json({ error: 'Not found' }, 404)
      const photos = await photosFor(c.env, c.get('userId'), [row])
      return c.json(
        mapRow(row, cooking, photos.get(row.id) ?? [], apiOrigin(c.env)),
        200,
      )
    },
  )
  app.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      request: {
        params,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: input
                .partial()
                .refine((value) => Object.keys(value).length > 0),
            },
          },
        },
      },
      responses: { 200: json, ...errors },
    }),
    async (c) => {
      if (await foodSealedState(c.env.DB, c.get('userId')))
        return c.json({ error: 'The records are encrypted now' }, 410)
      const data = c.req.valid('json')
      const columns: Record<string, string> = {
        content: 'content',
        amount: 'amount',
        recordedOn: 'recorded_on',
        recipe: 'recipe',
        timesEaten: 'times_eaten',
      }
      const entries = Object.entries(data)
      const id = c.req.valid('param').id,
        userId = c.get('userId')
      const result = await c.env.DB.prepare(
        `UPDATE ${table} SET ${entries.map(([key]) => `${columns[key]} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND user_id = ?`,
      )
        .bind(...entries.map(([, value]) => value), Date.now(), id, userId)
        .run()
      if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
      const row = await c.env.DB.prepare(
        `SELECT * FROM ${table} WHERE id = ? AND user_id = ?`,
      )
        .bind(id, userId)
        .first<Row>()
      if (!row) return c.json({ error: 'Not found' }, 404)
      const photos = await photosFor(c.env, userId, [row])
      return c.json(
        mapRow(row, cooking, photos.get(row.id) ?? [], apiOrigin(c.env)),
        200,
      )
    },
  )
  return app
}
export const mealsApp = recordApp(false)
export const cookingApp = recordApp(true)
