import { beforeEach, describe, expect, it, vi } from 'vitest'

import app from './index'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

// Unpadded base64url strings of the right decoded lengths.
const b64 = (bytes: number) => 'A'.repeat(Math.ceil((bytes * 4) / 3))
const MiB = 1024 * 1024
const passwordBundle = {
  kind: 1,
  kdf: 1,
  opslimit: '3',
  memlimit: String(64 * MiB),
  salt: 'B'.repeat(22),
  nonce: b64(24),
  ciphertext: b64(185),
}
const recoveryBundle = {
  kind: 2,
  kdf: 2,
  opslimit: '0',
  memlimit: '0',
  salt: b64(16),
  nonce: b64(24),
  ciphertext: b64(185),
}
const account = {
  keyVersion: '1',
  signingPublicKey: b64(32),
  receivingPublicKey: b64(32),
  createdAt: '1800000000',
  signature: b64(64),
  bundles: [passwordBundle, recoveryBundle],
  vault: { version: '1', nonce: b64(24), ciphertext: b64(40) },
}

function database(
  options: {
    key?: unknown
    vault?: unknown
    bundles?: unknown[]
    changes?: number
  } = {},
) {
  const firsts = [options.key ?? null, options.vault ?? null]
  const statement = {
    bind: vi.fn((..._values: unknown[]) => statement),
    first: vi.fn(() => Promise.resolve(firsts.shift() ?? null)),
    all: vi.fn().mockResolvedValue({ results: options.bundles ?? [] }),
    run: vi.fn().mockResolvedValue({ meta: { changes: options.changes ?? 1 } }),
  }
  return {
    prepare: vi.fn((_sql: string) => statement),
    batch: vi.fn().mockResolvedValue([]),
    statement,
  }
}

function request(
  path: string,
  method = 'GET',
  body?: unknown,
  db = database(),
  expectedUser = 'owner',
) {
  return app.request(
    `/api/v1/keys${path}`,
    {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(method === 'GET' ? {} : { 'X-Expected-User': expectedUser }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    { DB: db },
  )
}

const keyRow = {
  key_version: 1,
  signing_public: b64(32),
  receiving_public: b64(32),
  certificate_created_at: 1800000000,
  signature: b64(64),
}

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('account keys API', () => {
  it('requires a session', async () => {
    session.mockResolvedValue(null)
    expect((await request('/me')).status).toBe(401)
  })

  it('reports no keys before setup, without caching', async () => {
    const response = await request('/me')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual({ account: null })
  })

  it('returns the stored keys of the current key version', async () => {
    const db = database({
      key: keyRow,
      vault: { version: 3, nonce: b64(24), ciphertext: b64(40) },
      bundles: [
        { ...passwordBundle, opslimit: 3, memlimit: 64 * MiB, revision: 2 },
        { ...recoveryBundle, opslimit: 0, memlimit: 0, revision: 1 },
      ],
    })
    const response = await request('/me', 'GET', undefined, db)
    expect(await response.json()).toEqual({
      account: {
        ...account,
        bundles: [
          { revision: '2', ...passwordBundle },
          { revision: '1', ...recoveryBundle },
        ],
        vault: { ...account.vault, version: '3' },
      },
    })
    expect(db.statement.bind).toHaveBeenCalledWith('owner')
  })

  it('refuses writes prepared for another user or for nobody', async () => {
    const switched = database()
    const response = await request(
      '/me',
      'POST',
      account,
      switched,
      'someone-else',
    )
    expect(response.status).toBe(409)
    expect(switched.batch).not.toHaveBeenCalled()
    const unnamed = await app.request(
      '/api/v1/keys/me/vault',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyVersion: '1',
          expectedVersion: '1',
          vault: { version: '2', nonce: b64(24), ciphertext: b64(40) },
        }),
      },
      { DB: database() },
    )
    expect(unnamed.status).toBe(400)
  })

  it('creates the keys once', async () => {
    const db = database()
    expect((await request('/me', 'POST', account, db)).status).toBe(201)
    expect(db.batch).toHaveBeenCalledOnce()
    const existing = database({ key: keyRow })
    expect((await request('/me', 'POST', account, existing)).status).toBe(409)
    expect(existing.batch).not.toHaveBeenCalled()
  })

  it('answers 409 when a concurrent setup won', async () => {
    const db = database()
    db.batch.mockRejectedValue(new Error('UNIQUE constraint failed'))
    expect((await request('/me', 'POST', account, db)).status).toBe(409)
  })

  it.each([
    [
      'a weak password KDF',
      { bundles: [{ ...passwordBundle, opslimit: '1' }, recoveryBundle] },
    ],
    [
      'a heavy password KDF',
      {
        bundles: [
          { ...passwordBundle, memlimit: String(512 * MiB) },
          recoveryBundle,
        ],
      },
    ],
    [
      'a recovery row with a KDF',
      { bundles: [passwordBundle, { ...recoveryBundle, kdf: 1 }] },
    ],
    [
      'a recovery row with a salt',
      {
        bundles: [passwordBundle, { ...recoveryBundle, salt: 'B'.repeat(22) }],
      },
    ],
    ['two password rows', { bundles: [passwordBundle, passwordBundle] }],
    ['a short public key', { signingPublicKey: b64(31) }],
    ['padded base64', { signature: `${b64(64)}=` }],
    [
      'standard base64 characters',
      { signingPublicKey: `${b64(32).slice(1)}+` },
    ],
    ['a later key version', { keyVersion: '2' }],
    ['an extra field', { extra: true }],
  ])('refuses %s', async (_, change) => {
    const db = database()
    const response = await request('/me', 'POST', { ...account, ...change }, db)
    expect(response.status).toBe(400)
    expect(db.batch).not.toHaveBeenCalled()
  })

  it('replaces a bundle of the current key version only', async () => {
    expect(
      (
        await request(
          '/me/bundle',
          'PUT',
          { keyVersion: '1', expectedRevision: '1', bundle: passwordBundle },
          database({ key: keyRow }),
        )
      ).status,
    ).toBe(200)
    expect(
      (
        await request(
          '/me/bundle',
          'PUT',
          { keyVersion: '2', expectedRevision: '1', bundle: passwordBundle },
          database({ key: keyRow }),
        )
      ).status,
    ).toBe(409)
  })

  it('refuses a bundle replacement based on a revision someone else replaced', async () => {
    const db = database({ key: keyRow, changes: 0 })
    const response = await request(
      '/me/bundle',
      'PUT',
      { keyVersion: '1', expectedRevision: '1', bundle: passwordBundle },
      db,
    )
    expect(response.status).toBe(409)
    const sql = db.prepare.mock.calls.map(([text]) => text).join(' ')
    expect(sql).toMatch(/revision = revision \+ 1/)
    expect(sql).toMatch(/AND revision = \?/)
    expect(db.statement.bind).toHaveBeenLastCalledWith(
      1,
      3,
      64 * MiB,
      passwordBundle.salt,
      passwordBundle.nonce,
      passwordBundle.ciphertext,
      expect.any(Number),
      'owner',
      1,
      1,
      1,
    )
  })

  it('requires the revision that was read', async () => {
    const response = await request(
      '/me/bundle',
      'PUT',
      { keyVersion: '1', bundle: passwordBundle },
      database({ key: keyRow }),
    )
    expect(response.status).toBe(400)
  })

  it('updates the vault one version at a time, from the version read', async () => {
    const vault = { version: '5', nonce: b64(24), ciphertext: b64(40) }
    expect(
      (
        await request('/me/vault', 'PUT', {
          keyVersion: '1',
          expectedVersion: '4',
          vault,
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await request('/me/vault', 'PUT', {
          keyVersion: '1',
          expectedVersion: '3',
          vault,
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await request(
          '/me/vault',
          'PUT',
          { keyVersion: '1', expectedVersion: '4', vault },
          database({ changes: 0 }),
        )
      ).status,
    ).toBe(409)
  })
})
