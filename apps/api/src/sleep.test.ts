import { beforeEach, expect, it, vi } from 'vitest'
import app from './index'
import { sleepInputSchema } from './sleep'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))
const input = {
  sleptAt: '2026-11-05T23:00:00+09:00',
  wokeAt: '2026-11-06T07:00:00+09:00',
}
const row = {
  id: 'record',
  slept_at: '2026-11-05T14:00:00.000Z',
  woke_at: '2026-11-05T22:00:00.000Z',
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
  method: string,
  path = '',
  body?: unknown,
  db = database(),
  origin?: string,
) {
  return app.request(
    `/api/v1/sleep${path}`,
    {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(origin ? { Origin: origin } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    { DB: db },
  )
}
beforeEach(() => session.mockResolvedValue({ user: { id: 'owner' } }))
it('validates absolute times and normalizes different offsets across midnight', () => {
  expect(sleepInputSchema.parse(input)).toEqual({
    sleptAt: row.slept_at,
    wokeAt: row.woke_at,
  })
  expect(sleepInputSchema.parse({ wokeAt: input.wokeAt })).toEqual({
    sleptAt: null,
    wokeAt: row.woke_at,
  })
  expect(sleepInputSchema.parse({ sleptAt: input.sleptAt })).toEqual({
    sleptAt: row.slept_at,
    wokeAt: null,
  })
  for (const value of [
    {},
    { ...input, sleptAt: '2026-02-30T00:00:00Z' },
    { ...input, wokeAt: input.sleptAt },
    { ...input, wokeAt: '2026-11-05T13:00:00Z' },
    { ...input, sleptAt: '2026-11-05T23:00' },
    { ...input, wokeAt: '9999-12-31T23:00:00-09:00' },
    { ...input, sleptAt: '0000-01-01T00:00:00+09:00' },
  ])
    expect(sleepInputSchema.safeParse(value).success).toBe(false)
})
it('authenticates every operation before querying D1', async () => {
  session.mockResolvedValue(null)
  for (const [method, path] of [
    ['GET', ''],
    ['POST', ''],
    ['GET', '/record'],
    ['PATCH', '/record'],
  ]) {
    const db = database()
    expect(
      (await request(method, path, method === 'GET' ? undefined : input, db))
        .status,
    ).toBe(401)
    expect(db.prepare).not.toHaveBeenCalled()
  }
})
it('scopes pagination and detail reads to the session owner', async () => {
  const db = database()
  const response = await request('GET', '?limit=10&offset=20', undefined, db)
  expect(await response.json()).toMatchObject([
    { sleptAt: row.slept_at, wokeAt: row.woke_at },
  ])
  expect(db.prepare).toHaveBeenCalledWith(
    expect.stringContaining(
      'WHERE user_id = ? ORDER BY COALESCE(woke_at, slept_at) DESC',
    ),
  )
  expect(db.statement.bind).toHaveBeenCalledWith('owner', 10, 20)
  expect((await request('GET', '/record', undefined, db)).status).toBe(200)
  expect(db.statement.bind).toHaveBeenLastCalledWith('record', 'owner')
  db.statement.first.mockResolvedValue(null)
  expect((await request('GET', '/foreign', undefined, db)).status).toBe(404)
})
it('assigns ownership on creation and scopes updates to the owner', async () => {
  const db = database()
  const response = await request(
    'POST',
    '',
    { ...input, userId: 'foreign' },
    db,
  )
  expect(response.status).toBe(201)
  expect(await response.json()).toMatchObject({
    sleptAt: row.slept_at,
    wokeAt: row.woke_at,
  })
  expect(db.statement.bind.mock.calls[0]).toContain('owner')
  expect(db.statement.bind.mock.calls[0]).not.toContain('foreign')
  expect((await request('PATCH', '/record', input, db)).status).toBe(200)
  expect(
    (
      await request(
        'PATCH',
        '/record',
        { sleptAt: null, wokeAt: input.wokeAt },
        db,
      )
    ).status,
  ).toBe(200)
  expect(db.statement.bind).toHaveBeenCalledWith(
    null,
    row.woke_at,
    expect.any(Number),
    'record',
    'owner',
    null,
    null,
  )
  expect(db.prepare).toHaveBeenCalledWith(
    expect.stringContaining('WHERE id = ? AND user_id = ?'),
  )
  expect(db.prepare).toHaveBeenCalledWith(expect.stringContaining('RETURNING'))
  expect(db.statement.bind.mock.calls.at(-1)?.slice(3, 5)).toEqual([
    'record',
    'owner',
  ])
  // Nothing written; the record is still there.
  db.statement.first.mockResolvedValueOnce(null)
  // Changed since it was read: refused, not written over.
  expect(
    (
      await request(
        'PATCH',
        '/record',
        { ...input, expectedUpdatedAt: '2026-11-05T00:00:00.000Z' },
        db,
      )
    ).status,
  ).toBe(409)
  expect(db.statement.bind.mock.calls.at(-2)?.slice(-2)).toEqual([
    Date.parse('2026-11-05T00:00:00.000Z'),
    Date.parse('2026-11-05T00:00:00.000Z'),
  ])
  db.statement.first.mockResolvedValue(null)
  expect((await request('PATCH', '/foreign', input, db)).status).toBe(404)
})
it('rejects malformed requests, pagination and cross-origin writes without D1 access', async () => {
  const db = database()
  for (const method of ['POST', 'PATCH'])
    for (const body of [
      {},
      { sleptAt: null, wokeAt: null },
      { ...input, wokeAt: input.sleptAt },
    ])
      expect(
        (await request(method, method === 'PATCH' ? '/record' : '', body, db))
          .status,
      ).toBe(400)
  expect(
    (await request('PATCH', '/record', { wokeAt: input.wokeAt }, db)).status,
  ).toBe(400)
  expect((await request('POST', '', { wokeAt: input.wokeAt }, db)).status).toBe(
    201,
  )
  db.prepare.mockClear()
  for (const query of ['?limit=0', '?limit=101', '?offset=-1'])
    expect((await request('GET', query, undefined, db)).status).toBe(400)
  expect(
    (await request('POST', '', input, db, 'https://untrusted.example')).status,
  ).toBe(403)
  expect(db.prepare).not.toHaveBeenCalled()
})
it('publishes sleep operations in OpenAPI', async () => {
  const response = await app.request('/api/v1/openapi.json')
  const document = await response.json()
  expect(document).toHaveProperty(['paths', '/api/v1/sleep'])
  expect(document).toHaveProperty(['paths', '/api/v1/sleep/{id}'])
})
