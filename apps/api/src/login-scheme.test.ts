import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// How the login form sends the password (docs/e2ee-design.md 2.5): only
// accounts made before the derived value answer "legacy", until they move.

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: () => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          return id
            ? { user: { id, email: `${id}@example.invalid`, name: id } }
            : null
        },
      },
    }),
  }
})

let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>
let allowed = true

beforeEach(() => {
  sqlite = sqliteD1()
  allowed = true
  env = {
    DB: sqlite.d1,
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    AUTH_RATE_LIMITER: { limit: async () => ({ success: allowed }) },
  }
  for (const id of ['owner', 'passkeyonly'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  sqlite.db
    .prepare(
      `INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at)
       VALUES ('a1', 'owner', 'credential', 'owner', 'hash', 0)`,
    )
    .run()
})

const scheme = async (email: string) => {
  const response = await app.request(
    '/api/v1/login-scheme',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    },
    env,
  )
  return {
    status: response.status,
    body: response.ok ? await response.json<{ legacy: boolean }>() : null,
  }
}

const mark = (user: string, expected: string | null = user) =>
  app.request(
    '/api/v1/login-scheme/derived',
    {
      method: 'POST',
      headers: {
        'X-Test-User': user,
        ...(expected ? { 'X-Expected-User': expected } : {}),
      },
    },
    env,
  )

describe('the login scheme', () => {
  it('answers legacy only for a password account that has not moved', async () => {
    expect((await scheme('Owner@Example.invalid')).body).toEqual({
      legacy: true,
    })
    // No password: nothing to move. Unknown: answered as current.
    expect((await scheme('passkeyonly@example.invalid')).body).toEqual({
      legacy: false,
    })
    expect((await scheme('nobody@example.invalid')).body).toEqual({
      legacy: false,
    })
    expect((await mark('owner')).status).toBe(204)
    // Recording it again changes nothing.
    expect((await mark('owner')).status).toBe(204)
    expect((await scheme('owner@example.invalid')).body).toEqual({
      legacy: false,
    })
  })

  it('records the move only for the signed-in user it names', async () => {
    expect((await mark('owner', 'passkeyonly')).status).toBe(409)
    expect((await mark('owner', null)).status).toBe(400)
    expect(
      (
        await app.request(
          '/api/v1/login-scheme/derived',
          { method: 'POST' },
          env,
        )
      ).status,
    ).toBe(401)
    expect((await scheme('owner@example.invalid')).body).toEqual({
      legacy: true,
    })
  })

  it('is rate limited', async () => {
    allowed = false
    expect((await scheme('owner@example.invalid')).status).toBe(429)
  })
})
