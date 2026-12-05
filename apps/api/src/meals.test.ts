import { beforeEach, describe, expect, it, vi } from 'vitest'
import app from './index'
import { cookingInputSchema, costPerMeal, mealInputSchema } from './meals'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))
const meal = { content: 'カレー', amount: 1000, recordedOn: '2026-10-27' }
const cooking = { ...meal, recipe: '野菜を煮込む', timesEaten: 3 }
const row = {
  id: 'record',
  content: meal.content,
  amount: 1000,
  recorded_on: meal.recordedOn,
  recipe: cooking.recipe,
  times_eaten: 3,
  created_at: 1,
  updated_at: 2,
}
function database() {
  const statement = {
    bind: vi.fn((..._args: unknown[]) => statement),
    all: vi.fn().mockResolvedValue({ results: [row] }),
    first: vi.fn().mockResolvedValue(row),
    run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
  }
  return { prepare: vi.fn((_sql: string) => statement), statement }
}
function request(
  kind: string,
  method: string,
  path = '',
  body?: unknown,
  db = database(),
) {
  return app.request(
    `/api/v1/${kind}${path}`,
    {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body === undefined || method === 'GET'
        ? {}
        : { body: JSON.stringify(body) }),
    },
    { DB: db },
  )
}
beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})
describe('food inputs and cost', () => {
  it('preserves fractional cost and handles zero meals', () => {
    expect(costPerMeal(1000, 3)).toBeCloseTo(333.333333)
    expect(costPerMeal(1000, 0)).toBeNull()
    expect(costPerMeal(0, 2)).toBe(0)
  })
  it('rejects invalid dates, blank text, fractional yen and invalid counts', () => {
    for (const patch of [
      { content: ' ' },
      { amount: -1 },
      { amount: 0.5 },
      { recordedOn: '2026-02-30' },
    ])
      expect(mealInputSchema.safeParse({ ...meal, ...patch }).success).toBe(
        false,
      )
    for (const timesEaten of [-1, 0.5, 100001])
      expect(
        cookingInputSchema.safeParse({ ...cooking, timesEaten }).success,
      ).toBe(false)
    expect(
      cookingInputSchema.safeParse({ ...cooking, timesEaten: 0 }).success,
    ).toBe(true)
  })
})
for (const kind of ['meals', 'cooking'])
  describe(`${kind} API`, () => {
    const input = kind === 'cooking' ? cooking : meal
    it('authenticates every operation before accessing D1', async () => {
      session.mockResolvedValue(null)
      for (const [method, path] of [
        ['GET', ''],
        ['POST', ''],
        ['GET', '/record'],
        ['PATCH', '/record'],
      ]) {
        const db = database()
        expect((await request(kind, method, path, input, db)).status).toBe(401)
        expect(db.prepare).not.toHaveBeenCalled()
      }
    })
    it('scopes paginated lists to the session user', async () => {
      const db = database()
      const response = await request(
        kind,
        'GET',
        '?limit=10&offset=20',
        undefined,
        db,
      )
      expect(response.status).toBe(200)
      expect(db.prepare).toHaveBeenCalledWith(
        expect.stringContaining('WHERE user_id = ?'),
      )
      expect(db.statement.bind).toHaveBeenCalledWith('owner', 10, 20)
      if (kind === 'cooking')
        expect(await response.json()).toMatchObject([{ costPerMeal: 1000 / 3 }])
    })
    it('creates records with server-assigned ownership', async () => {
      const db = database()
      expect(
        (await request(kind, 'POST', '', { ...input, userId: 'attacker' }, db))
          .status,
      ).toBe(201)
      // [0] asks whether the records moved; [1] is the INSERT.
      expect(db.statement.bind.mock.calls[1]).toContain('owner')
      expect(db.statement.bind.mock.calls[1]).not.toContain('attacker')
    })
    it('scopes reads and partial updates to the owner', async () => {
      const db = database()
      expect(
        (await request(kind, 'PATCH', '/record', { amount: 200 }, db)).status,
      ).toBe(200)
      // The first statement asks whether the records moved (food-sealed.ts).
      expect(db.prepare.mock.calls[0][0]).toContain('FROM food_sealed')
      expect(db.prepare.mock.calls[1][0]).toContain(
        'WHERE id = ? AND user_id = ?',
      )
      expect(db.prepare.mock.calls[1][0]).not.toContain('recipe =')
      expect(db.statement.bind.mock.calls[1].slice(-2)).toEqual([
        'record',
        'owner',
      ])
      db.statement.first.mockResolvedValue(null)
      expect(
        (await request(kind, 'GET', '/someone-elses', undefined, db)).status,
      ).toBe(404)
      db.statement.run.mockResolvedValue({ meta: { changes: 0 } })
      expect(
        (await request(kind, 'PATCH', '/someone-elses', { amount: 0 }, db))
          .status,
      ).toBe(404)
    })
    it('rejects empty edits and invalid payloads without writing', async () => {
      const db = database()
      expect((await request(kind, 'PATCH', '/record', {}, db)).status).toBe(400)
      expect(
        (await request(kind, 'POST', '', { ...input, amount: -1 }, db)).status,
      ).toBe(400)
      expect(db.prepare).not.toHaveBeenCalled()
    })
  })

it('rejects cross-origin writes to both record APIs', async () => {
  for (const kind of ['meals', 'cooking']) {
    const db = database()
    const response = await app.request(
      `/api/v1/${kind}`,
      {
        method: 'POST',
        headers: {
          Origin: 'https://untrusted.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cooking),
      },
      { DB: db },
    )
    expect(response.status).toBe(403)
    expect(db.prepare).not.toHaveBeenCalled()
  }
})
it('recalculates cooking cost after changing the count and rejects invalid pagination', async () => {
  const db = database()
  db.statement.first.mockResolvedValue({ ...row, times_eaten: 4 })
  const response = await request(
    'cooking',
    'PATCH',
    '/record',
    { timesEaten: 4 },
    db,
  )
  expect(await response.json()).toMatchObject({
    costPerMeal: 250,
    timesEaten: 4,
  })
  for (const query of ['?limit=0', '?limit=101', '?offset=-1'])
    expect((await request('meals', 'GET', query)).status).toBe(400)
})
