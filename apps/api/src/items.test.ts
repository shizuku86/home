import { beforeEach, describe, expect, it, vi } from 'vitest'

import app from './index'
import { itemInputSchema, reminderTime } from './items'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

const row = {
  id: 'towel',
  user_id: 'owner',
  name: '浴室タオル',
  category: 'linen',
  notes: 'Keep this',
  started_at: Date.parse('2026-01-01T00:00:00Z'),
  lifetime_days: 30,
  expires_at: null,
  reminder_lead_days: 2,
  status: 'active',
  reminder_at: Date.parse('2026-01-29T00:00:00Z'),
  notified_at: 123,
  created_at: 1,
  updated_at: 1,
}
function database() {
  const statement = {
    bind: vi.fn((..._values: unknown[]) => statement),
    first: vi.fn().mockResolvedValue(row),
    all: vi.fn().mockResolvedValue({ results: [row] }),
    run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
  }
  return { prepare: vi.fn(() => statement), statement }
}
function request(
  path: string,
  method = 'GET',
  body?: unknown,
  db = database(),
) {
  return app.request(
    `/api/v1/items${path}`,
    {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    { DB: db },
  )
}
beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('item scheduling', () => {
  it('calculates towel replacement time with advance notice', () => {
    expect(
      reminderTime(
        itemInputSchema.parse({
          name: 'タオル',
          startedAt: '2026-01-01T00:00:00Z',
          lifetimeDays: 30,
          reminderLeadDays: 2,
        }),
      ),
    ).toBe(Date.parse('2026-01-29T00:00:00Z'))
  })
  it('uses the earlier of food expiry and lifetime after opening, with timezone offsets', () => {
    expect(
      reminderTime(
        itemInputSchema.parse({
          name: '牛乳',
          startedAt: '2026-01-01T09:00:00+09:00',
          lifetimeDays: 5,
          expiresAt: '2026-01-03T00:00:00Z',
        }),
      ),
    ).toBe(Date.parse('2026-01-03T00:00:00Z'))
  })
  it('allows unscheduled items but requires a start for lifetime calculations', () => {
    expect(reminderTime(itemInputSchema.parse({ name: '未開封' }))).toBeNull()
    expect(() =>
      reminderTime(itemInputSchema.parse({ name: 'タオル', lifetimeDays: 3 })),
    ).toThrow('requires startedAt')
  })
})

describe('private item API', () => {
  it('requires authentication for every operation', async () => {
    session.mockResolvedValue(null)
    for (const [method, path] of [
      ['GET', ''],
      ['POST', ''],
      ['GET', '/towel'],
      ['PATCH', '/towel'],
      ['DELETE', '/towel'],
      ['POST', '/towel/acknowledge'],
    ]) {
      const db = database()
      expect((await request(path, method, undefined, db)).status).toBe(401)
      expect(db.prepare).not.toHaveBeenCalled()
    }
  })
  it('creates a schedule owned by the session user', async () => {
    const db = database()
    expect(
      (
        await request(
          '',
          'POST',
          {
            name: 'タオル',
            startedAt: '2026-01-01T00:00:00Z',
            lifetimeDays: 30,
          },
          db,
        )
      ).status,
    ).toBe(201)
    // [0] asks whether the items moved (items-sealed.ts).
    expect(db.statement.bind.mock.calls[1]).toEqual([
      expect.any(String),
      'owner',
      'タオル',
      null,
      null,
      row.started_at,
      30,
      null,
      0,
      'active',
      Date.parse('2026-01-31T00:00:00Z'),
      expect.any(Number),
      expect.any(Number),
    ])
  })
  it('rejects invalid dates, lifetimes, empty updates, and injected ownership', async () => {
    for (const body of [
      { name: ' ' },
      { name: '食品', expiresAt: '2026-02-30T00:00:00Z' },
      { name: '食品', lifetimeDays: -1 },
      { name: '食品', userId: 'other' },
      { name: '食品', lifetimeDays: 3 },
    ]) {
      expect((await request('', 'POST', body)).status).toBe(400)
    }
    expect((await request('/towel', 'PATCH', {})).status).toBe(400)
    expect(
      (await request('', 'POST', { name: '食品', expiresAt: '2026-01-01' }))
        .status,
    ).toBe(400)
  })
  it('keeps unspecified values and acknowledgement on a name-only patch', async () => {
    const db = database()
    expect(
      (await request('/towel', 'PATCH', { name: '新しい名前' }, db)).status,
    ).toBe(200)
    expect(db.statement.bind.mock.calls[2]).toEqual([
      '新しい名前',
      'linen',
      'Keep this',
      row.started_at,
      30,
      null,
      2,
      'active',
      row.reminder_at,
      123,
      expect.any(Number),
      'towel',
      'owner',
    ])
  })
  it('resets acknowledgement when changing the schedule', async () => {
    const db = database()
    await request('/towel', 'PATCH', { lifetimeDays: 60 }, db)
    expect(db.statement.bind.mock.calls[2][9]).toBeNull()
  })
  it('filters due reminders and scopes queries to the authenticated owner', async () => {
    const db = database()
    expect(
      (await request('?due=true&limit=10&offset=20', 'GET', undefined, db))
        .status,
    ).toBe(200)
    expect(db.prepare).toHaveBeenCalledWith(
      expect.stringContaining(
        "status = 'active' AND reminder_at <= ? AND notified_at IS NULL",
      ),
    )
    expect(db.statement.bind).toHaveBeenCalledWith(
      'owner',
      null,
      null,
      'true',
      expect.any(Number),
      10,
      20,
    )
  })
  it('returns 404 for inaccessible records on reads, updates, deletion, and acknowledgement', async () => {
    for (const [method, path, body] of [
      ['GET', '/other', undefined],
      ['PATCH', '/other', { name: 'x' }],
      ['DELETE', '/other', undefined],
      ['POST', '/other/acknowledge', undefined],
    ] as const) {
      const db = database()
      db.statement.first.mockResolvedValue(null)
      db.statement.run.mockResolvedValue({ meta: { changes: 0 } })
      expect((await request(path, method, body, db)).status).toBe(404)
      expect(db.statement.bind.mock.calls[1]).toContain('owner')
    }
  })
  it('acknowledges only due active items without overwriting a previous acknowledgement', async () => {
    const db = database()
    expect(
      (await request('/towel/acknowledge', 'POST', undefined, db)).status,
    ).toBe(200)
    expect(db.prepare).toHaveBeenCalledWith(
      expect.stringContaining('COALESCE(notified_at, ?)'),
    )
    expect(db.prepare).toHaveBeenCalledWith(
      expect.stringContaining("status = 'active' AND reminder_at <= ?"),
    )
  })
  it('rejects untrusted browser mutations and publishes OpenAPI routes', async () => {
    expect(
      (
        await app.request('/api/v1/items', {
          method: 'POST',
          headers: { Origin: 'https://example.com' },
        })
      ).status,
    ).toBe(403)
    const response = await app.request('/api/v1/openapi.json')
    const spec = await response.json()
    expect(spec).toHaveProperty(['paths', '/api/v1/items'])
    expect(spec).toHaveProperty(['paths', '/api/v1/items/{id}/acknowledge'])
  })
})
