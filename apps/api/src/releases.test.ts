import { beforeEach, describe, expect, it, vi } from 'vitest'

import { releasesApp } from './releases'

const { session, checkReleases } = vi.hoisted(() => ({
  session: vi.fn(),
  checkReleases: vi.fn(),
}))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))
vi.mock('./release-watch', () => ({
  checkReleases,
  syncAutoWatches: vi.fn(),
}))

function database(changes = 1) {
  const statement = {
    bind: vi.fn((..._values: unknown[]) => statement),
    all: vi.fn().mockResolvedValue({ results: [] }),
    first: vi.fn().mockResolvedValue({
      id: 'w',
      kind: 'keyword',
      query: 'TypeScript',
      origin: 'manual',
      enabled: 1,
      last_checked_at: null,
      count: 0,
    }),
    run: vi.fn().mockResolvedValue({ meta: { changes } }),
  }
  return {
    prepare: vi.fn((_sql: string) => statement),
    batch: vi.fn().mockResolvedValue([]),
    statement,
  }
}

const json = (body: unknown, method = 'POST') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
  checkReleases.mockReset()
})

describe('releases API', () => {
  it('requires a session', async () => {
    session.mockResolvedValue(null)
    for (const [path, init] of [
      ['/', {}],
      ['/watches', {}],
      ['/check', { method: 'POST' }],
    ] as const) {
      const response = await releasesApp.request(path, init, {
        DB: database(),
      })
      expect(response.status).toBe(401)
    }
  })

  it('scopes item updates to the signed-in user', async () => {
    const db = database()
    const response = await releasesApp.request(
      '/items/item-1',
      json({ status: 'dismissed' }, 'PATCH'),
      { DB: db },
    )
    expect(response.status).toBe(204)
    expect(db.prepare.mock.calls[0][0]).toContain('AND user_id = ?')
    expect(db.statement.bind).toHaveBeenCalledWith(
      'dismissed',
      expect.any(Number),
      'item-1',
      'owner',
    )
  })

  it('returns 404 for another user’s item', async () => {
    const response = await releasesApp.request(
      '/items/not-mine',
      json({ status: 'seen' }, 'PATCH'),
      { DB: database(0) },
    )
    expect(response.status).toBe(404)
  })

  it('only deletes manual watches', async () => {
    const db = database()
    const response = await releasesApp.request(
      '/watches/w',
      { method: 'DELETE' },
      { DB: db },
    )
    expect(response.status).toBe(204)
    expect(db.prepare.mock.calls[0][0]).toContain("origin = 'manual'")
  })

  it('validates and normalizes new watches', async () => {
    const bad = await releasesApp.request(
      '/watches',
      json({ kind: 'genre', query: 'x' }),
      { DB: database() },
    )
    expect(bad.status).toBe(400)
    const db = database()
    const created = await releasesApp.request(
      '/watches',
      json({ kind: 'keyword', query: '  TypeScript ' }),
      { DB: db },
    )
    expect(created.status).toBe(201)
    expect(db.statement.bind.mock.calls.flat()).toContain('TypeScript')
  })

  it('reports whether checking is available', async () => {
    checkReleases.mockResolvedValue({
      status: 'checked',
      added: 2,
      searches: 3,
    })
    const response = await releasesApp.request(
      '/check',
      { method: 'POST' },
      { DB: database(), GOOGLE_BOOKS_API_KEY: 'key' },
    )
    expect(await response.json()).toEqual({ added: 2, enabled: true })
    expect(checkReleases).toHaveBeenCalledWith(expect.anything(), 'owner', {
      manual: true,
    })
    checkReleases.mockResolvedValue({ status: 'disabled' })
    const disabled = await releasesApp.request(
      '/check',
      { method: 'POST' },
      { DB: database() },
    )
    expect(await disabled.json()).toEqual({ added: 0, enabled: false })
  })

  it.each([
    [{ status: 'cooldown', retryAfterSeconds: 120 }, 'cooldown', '120'],
    [{ status: 'exhausted' }, 'exhausted', '3600'],
    [{ status: 'busy' }, 'busy', '10'],
  ])(
    'answers 429 when the check is throttled (%o)',
    async (result, error, retry) => {
      checkReleases.mockResolvedValue(result)
      const response = await releasesApp.request(
        '/check',
        { method: 'POST' },
        { DB: database(), GOOGLE_BOOKS_API_KEY: 'key' },
      )
      expect(response.status).toBe(429)
      expect(response.headers.get('Retry-After')).toBe(retry)
      expect(await response.json()).toMatchObject({ error })
    },
  )
})
