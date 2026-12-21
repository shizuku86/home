import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// The devices' hold against a real SQLite database with every migration.
// The session is read from a test header.

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: () => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          if (!id) return null
          return { user: { id, email: `${id}@example.invalid`, name: id } }
        },
      },
    }),
  }
})

const WEB = 'http://localhost:3000'

let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>

function call(
  options: {
    method?: string
    user?: string
    body?: unknown
    origin?: string | null
  } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (options.user) {
    headers['X-Test-User'] = options.user
    if (method !== 'GET') headers['X-Expected-User'] = options.user
  }
  if (options.origin !== null) headers.Origin = options.origin ?? WEB
  return app.request(
    '/api/v1/control',
    {
      method,
      headers,
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    },
    env,
  )
}

const read = async (user: string) =>
  (await call({ user })).json<{ controlled: boolean; changedAt: number }>()

const put = (user: string, controlled: unknown, origin?: string | null) =>
  call({ method: 'PUT', user, body: { controlled }, origin })

beforeEach(() => {
  sqlite = sqliteD1()
  env = {
    DB: sqlite.d1,
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    BETTER_AUTH_SECRET: 'test secret',
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
  }
  for (const id of ['owner', 'member'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
})

describe('the devices’ hold', () => {
  it('starts free, never set', async () => {
    expect(await read('owner')).toEqual({ controlled: false, changedAt: 0 })
  })

  it('holds and frees, each user their own', async () => {
    const held = await put('owner', true)
    expect(held.status).toBe(200)
    const after = await read('owner')
    expect(after.controlled).toBe(true)
    expect(after.changedAt).toBeGreaterThan(0)
    expect((await read('member')).controlled).toBe(false)

    await put('owner', false)
    expect((await read('owner')).controlled).toBe(false)
  })

  it('makes every press a newer change, the same value too', async () => {
    const first = await (await put('owner', true)).json<{ changedAt: number }>()
    const again = await (await put('owner', true)).json<{ changedAt: number }>()
    expect(again.changedAt).toBeGreaterThan(first.changedAt)
    expect((await read('owner')).changedAt).toBe(again.changedAt)
  })

  it('answers no one signed out, and no change from elsewhere', async () => {
    expect((await call()).status).toBe(401)
    expect((await put('owner', true, 'https://evil.example')).status).toBe(403)
    expect((await put('owner', true, null)).status).toBe(403)
    expect((await put('owner', 'yes')).status).toBe(400)
    expect((await read('owner')).controlled).toBe(false)
  })

  it('is never cached', async () => {
    const response = await call({ user: 'owner' })
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })
})
