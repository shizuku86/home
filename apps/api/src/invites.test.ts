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
const b64 = (bytes: number) => 'A'.repeat(Math.ceil((bytes * 4) / 3))
const ID = '0b9e6a52-8f0e-4f7a-9a43-3f1c2d4e5f60'
const ID2 = '0b9e6a52-8f0e-4f7a-9a43-3f1c2d4e5f61'

let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>

function addUser(id: string, keys = true) {
  sqlite.db
    .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
    .run(id, `name of ${id}`, `${id}@example.invalid`)
  if (keys)
    sqlite.db
      .prepare(
        `INSERT INTO user_key (user_id, key_version, signing_public,
          receiving_public, certificate_created_at, signature, created_at)
        VALUES (?, 1, ?, ?, 1, ?, 1)`,
      )
      .run(id, `sign-${id}`, `recv-${id}`, `sig-${id}`)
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

async function create(id = ID, kind = 1, user = 'owner') {
  const response = await call('', { method: 'POST', user, body: { id, kind } })
  return {
    status: response.status,
    body: await response.json<{ code: string; expiresAt: number }>(),
  }
}

const signup = (code: string, email = 'friend@example.invalid') => ({
  code,
  name: 'Friend',
  email,
  password: 'a long enough password',
})

function row(id = ID) {
  return sqlite.db.prepare(`SELECT * FROM invite WHERE id = ?`).get(id) as {
    failed_attempts: number
    used_at: number | null
    used_by: string | null
    proof: string | null
    code_hmac: string
  }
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
  it('lets only the operator invite new accounts, with a one-time code', async () => {
    const created = await create()
    expect(created.status).toBe(201)
    expect(created.body.code).toMatch(/^[0-9]{8}$/)
    // Only an HMAC of the code is stored.
    expect(row().code_hmac).not.toContain(created.body.code)
    expect((await create(ID2, 1, 'member')).status).toBe(403)
  })

  it('lets any user with keys make a verification link', async () => {
    expect((await create(ID, 2, 'member')).status).toBe(201)
    addUser('keyless', false)
    expect((await create(ID2, 2, 'keyless')).status).toBe(409)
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
        body: JSON.stringify({ id: ID, kind: 1 }),
      },
      env,
    )
    expect(response.status).toBe(409)
  })
})

describe('redeeming an account invite', () => {
  it('creates exactly the invited account and signs it in', async () => {
    const { code } = (await create()).body
    const response = await call(`/${ID}/redeem`, {
      method: 'POST',
      body: signup(code.replace(/(\d{4})/, '$1-')),
    })
    expect(response.status).toBe(201)
    expect(response.headers.get('Set-Cookie')).toContain('session=abc')
    expect(auth.allowed).toEqual(['friend@example.invalid'])
    expect(row().used_by).toBe('new')
    // The invite page sends the derived login password (2.5).
    expect(
      sqlite.db
        .prepare(`SELECT user_id FROM login_derived WHERE user_id = 'new'`)
        .get(),
    ).toBeDefined()
    // Used once only.
    expect(
      (await call(`/${ID}/redeem`, { method: 'POST', body: signup(code) }))
        .status,
    ).toBe(410)
  })

  it('locks the invite after 5 wrong codes, even for the right one', async () => {
    const { code } = (await create()).body
    const wrong = code === '00000000' ? '11111111' : '00000000'
    const attempts = await Promise.all(
      Array.from({ length: 8 }, () =>
        call(`/${ID}/redeem`, { method: 'POST', body: signup(wrong) }),
      ),
    )
    expect(attempts.map((r) => r.status).sort()).toEqual([
      403, 403, 403, 403, 403, 410, 410, 410,
    ])
    expect(row().failed_attempts).toBe(5)
    const right = await call(`/${ID}/redeem`, {
      method: 'POST',
      body: signup(code),
    })
    expect(right.status).toBe(410)
    expect(auth.signUp).not.toHaveBeenCalled()
  })

  it('does not count the right code as a failed attempt', async () => {
    const { code } = (await create()).body
    await call(`/${ID}/redeem`, { method: 'POST', body: signup(code) })
    expect(row().failed_attempts).toBe(0)
  })

  it('refuses expired invites and calls from other origins', async () => {
    const { code } = (await create()).body
    expect(
      (
        await call(`/${ID}/redeem`, {
          method: 'POST',
          body: signup(code),
          origin: null,
        })
      ).status,
    ).toBe(403)
    sqlite.db.prepare(`UPDATE invite SET expires_at = 1`).run()
    expect(
      (await call(`/${ID}/redeem`, { method: 'POST', body: signup(code) }))
        .status,
    ).toBe(410)
  })

  it('frees the invite again when the account could not be created', async () => {
    const { code } = (await create()).body
    auth.signUp.mockResolvedValueOnce(new Response('{}', { status: 422 }))
    expect(
      (await call(`/${ID}/redeem`, { method: 'POST', body: signup(code) }))
        .status,
    ).toBe(409)
    expect(row().used_at).toBeNull()
    expect(
      (await call(`/${ID}/redeem`, { method: 'POST', body: signup(code) }))
        .status,
    ).toBe(201)
  })

  it('cannot redeem a verification link', async () => {
    const { code } = (await create(ID, 2)).body
    expect(
      (await call(`/${ID}/redeem`, { method: 'POST', body: signup(code) }))
        .status,
    ).toBe(410)
  })
})

describe('verification links, keys and proofs', () => {
  it('relays the inviter’s keys and one proof to the person who used it', async () => {
    const { code } = (await create(ID, 2, 'member')).body
    // Not by the person who made it.
    expect(
      (
        await call(`/${ID}/claim`, {
          method: 'POST',
          user: 'member',
          body: { code },
        })
      ).status,
    ).toBe(410)
    expect(
      (
        await call(`/${ID}/claim`, {
          method: 'POST',
          user: 'owner',
          body: { code },
        })
      ).status,
    ).toBe(200)

    const inviter = await call(`/${ID}/inviter`, { user: 'owner' })
    expect(await inviter.json()).toEqual({
      kind: 2,
      inviter: { id: 'member', name: 'name of member' },
      key: {
        keyVersion: '1',
        signingPublicKey: 'sign-member',
        receivingPublicKey: 'recv-member',
        createdAt: '1',
        signature: 'sig-member',
      },
      proofSent: false,
    })
    addUser('other')
    expect((await call(`/${ID}/inviter`, { user: 'other' })).status).toBe(410)

    const proof = { keyVersion: '1', proof: b64(32) }
    expect(
      (
        await call(`/${ID}/proof`, {
          method: 'POST',
          user: 'other',
          body: proof,
        })
      ).status,
    ).toBe(409)
    expect(
      (
        await call(`/${ID}/proof`, {
          method: 'POST',
          user: 'owner',
          body: { ...proof, keyVersion: '2' },
        })
      ).status,
    ).toBe(409)
    expect(
      (
        await call(`/${ID}/proof`, {
          method: 'POST',
          user: 'owner',
          body: proof,
        })
      ).status,
    ).toBe(200)
    // Only once: a later proof cannot replace it.
    expect(
      (
        await call(`/${ID}/proof`, {
          method: 'POST',
          user: 'owner',
          body: proof,
        })
      ).status,
    ).toBe(409)

    const list = await (
      await call('', { user: 'member' })
    ).json<{ invites: unknown[] }>()
    expect(list.invites).toEqual([
      expect.objectContaining({
        id: ID,
        invitee: { id: 'owner', name: 'name of owner' },
        proof: {
          proof: b64(32),
          key: expect.objectContaining({ signingPublicKey: 'sign-owner' }),
        },
      }),
    ])
    // Nobody else sees it, and only its maker can delete it.
    expect(
      (await (await call('', { user: 'owner' })).json<{ invites: [] }>())
        .invites,
    ).toEqual([])
    await call(`/${ID}`, { method: 'DELETE', user: 'owner' })
    expect(row()).toBeDefined()
    await call(`/${ID}`, { method: 'DELETE', user: 'member' })
    expect(row()).toBeUndefined()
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
