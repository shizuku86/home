import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// The invite API against a real SQLite database with every migration. The
// session is read from a test header; signing up inserts the user the way
// Better Auth would, and records the e-mail the auth instance allowed.

const { auth } = vi.hoisted(() => ({
  auth: {
    signUp: vi.fn(),
    allowed: [] as (string | undefined)[],
  },
}))
vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: (_env: unknown, options: { invitedEmail?: string } = {}) => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          if (!id) return null
          return { user: { id, email: `${id}@example.invalid`, name: id } }
        },
        signUpEmail: async (input: unknown) => {
          auth.allowed.push(options.invitedEmail)
          return auth.signUp(input) as Promise<Response>
        },
      },
    }),
  }
})

const WEB = 'http://localhost:3000'

let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>

function addUser(id: string) {
  sqlite.db
    .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
    .run(id, `name of ${id}`, `${id}@example.invalid`)
}

function call(
  path: string,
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
    `/api/v1/invites${path}`,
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

async function create(user = 'owner') {
  const response = await call('', { method: 'POST', user })
  return {
    status: response.status,
    body: await response.json<{ id: string; expiresAt: number }>(),
  }
}

const signup = (email = 'friend@example.invalid') => ({
  name: 'Friend',
  email,
  password: 'a long enough password',
})

function row(id: string) {
  return sqlite.db.prepare(`SELECT * FROM invite WHERE id = ?`).get(id) as
    { used_at: number | null; used_by: string | null } | undefined
}

beforeEach(() => {
  sqlite = sqliteD1()
  env = {
    DB: sqlite.d1,
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    BETTER_AUTH_SECRET: 'test secret',
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
  }
  addUser('owner')
  addUser('member')
  auth.allowed = []
  auth.signUp.mockImplementation(async () => {
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES ('new', 'Friend', ?)`)
      .run('friend@example.invalid')
    return new Response(JSON.stringify({ user: { id: 'new' } }), {
      headers: { 'Set-Cookie': 'session=abc; HttpOnly' },
    })
  })
})

describe('creating invites', () => {
  it('gives the operator a short link id, and nobody else', async () => {
    const created = await create()
    expect(created.status).toBe(201)
    expect(created.body.id).toMatch(/^[23456789a-hjkmnp-z]{10}$/)
    expect((await create('member')).status).toBe(403)
  })

  it('refuses a write prepared for another user', async () => {
    const response = await app.request(
      '/api/v1/invites',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Test-User': 'owner',
          'X-Expected-User': 'member',
        },
      },
      env,
    )
    expect(response.status).toBe(409)
  })

  it('lists and cancels only the inviter’s own links', async () => {
    const { id } = (await create()).body
    const list = await call('', { user: 'owner' })
    expect(
      (await list.json<{ invites: { id: string }[] }>()).invites.map(
        (i) => i.id,
      ),
    ).toEqual([id])
    await call(`/${id}`, { method: 'DELETE', user: 'member' })
    expect(row(id)).toBeDefined()
    await call(`/${id}`, { method: 'DELETE', user: 'owner' })
    expect(row(id)).toBeUndefined()
  })
})

describe('using an invite', () => {
  it('tells who sent a usable link, and nothing for others', async () => {
    const { id } = (await create()).body
    const response = await call(`/${id}`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ inviter: 'name of owner' })
    expect((await call('/2222222222')).status).toBe(410)
    expect((await call('/not-an-id')).status).toBe(400)
  })

  it('creates exactly the invited account and signs it in', async () => {
    const { id } = (await create()).body
    const response = await call(`/${id}/redeem`, {
      method: 'POST',
      body: signup(),
    })
    expect(response.status).toBe(201)
    expect(response.headers.get('Set-Cookie')).toContain('session=abc')
    expect(auth.allowed).toEqual(['friend@example.invalid'])
    expect(row(id)?.used_by).toBe('new')
    // The invite page sends the derived login password (2.5).
    expect(
      sqlite.db
        .prepare(`SELECT user_id FROM login_derived WHERE user_id = 'new'`)
        .get(),
    ).toBeDefined()
    // Used once only, even by parallel requests.
    expect(
      (await call(`/${id}/redeem`, { method: 'POST', body: signup() })).status,
    ).toBe(410)
    expect((await call(`/${id}`)).status).toBe(410)
  })

  it('lets only one of parallel sign-ups take the invite', async () => {
    const { id } = (await create()).body
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        call(`/${id}/redeem`, { method: 'POST', body: signup() }),
      ),
    )
    expect(results.map((r) => r.status).sort()).toEqual([201, 410, 410, 410])
    expect(auth.signUp).toHaveBeenCalledTimes(1)
  })

  it('refuses expired invites and calls from other origins', async () => {
    const { id } = (await create()).body
    expect(
      (
        await call(`/${id}/redeem`, {
          method: 'POST',
          body: signup(),
          origin: null,
        })
      ).status,
    ).toBe(403)
    sqlite.db.prepare(`UPDATE invite SET expires_at = 1`).run()
    expect(
      (await call(`/${id}/redeem`, { method: 'POST', body: signup() })).status,
    ).toBe(410)
  })

  it('frees the invite again when the account could not be created', async () => {
    const { id } = (await create()).body
    auth.signUp.mockResolvedValueOnce(new Response('{}', { status: 422 }))
    expect(
      (await call(`/${id}/redeem`, { method: 'POST', body: signup() })).status,
    ).toBe(409)
    expect(row(id)?.used_at).toBeNull()
    expect(
      (await call(`/${id}/redeem`, { method: 'POST', body: signup() })).status,
    ).toBe(201)
  })

  it('still signs the new account in if recording the invite fails', async () => {
    const { id } = (await create()).body
    sqlite.db.exec(`DROP TABLE login_derived`)
    const response = await call(`/${id}/redeem`, {
      method: 'POST',
      body: signup(),
    })
    expect(response.status).toBe(201)
    expect(response.headers.get('Set-Cookie')).toContain('session=abc')
  })

  it('does not accept an old-style invite', async () => {
    sqlite.db
      .prepare(
        `INSERT INTO invite (id, inviter_id, kind, code_hmac, created_at,
          expires_at) VALUES (?, 'owner', 1, 'x', 1, ?)`,
      )
      .run('0b9e6a52-8f0e-4f7a-9a43-3f1c2d4e5f60', Date.now() + 1e9)
    expect(
      (
        await call('/0b9e6a52-8f0e-4f7a-9a43-3f1c2d4e5f60/redeem', {
          method: 'POST',
          body: signup(),
        })
      ).status,
    ).toBe(400)
  })
})

describe('operator-only pages', () => {
  it('keeps Cloudflare usage from invited users', async () => {
    const response = await app.request(
      '/api/v1/cloudflare/usage',
      { headers: { 'X-Test-User': 'member' } },
      env,
    )
    expect(response.status).toBe(403)
  })
})
