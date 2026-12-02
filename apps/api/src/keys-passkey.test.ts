import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// The keys wrapped by a passkey (docs/e2ee-design.md 2.6): stored and
// returned only for the user's own, still registered passkeys.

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
const MINE = 'MyOwnPasskeyCredential01'
const THEIRS = 'SomeoneElsesCredential01'
const row = {
  keyVersion: '1',
  nonce: 'A'.repeat(32),
  ciphertext: 'B'.repeat(200),
}

beforeEach(() => {
  sqlite = sqliteD1()
  env = { DB: sqlite.d1, AUTH_ALLOWED_EMAIL: 'owner@example.invalid' }
  for (const [id, credential] of [
    ['owner', MINE],
    ['other', THEIRS],
  ]) {
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
    sqlite.db
      .prepare(
        `INSERT INTO user_key (user_id, key_version, signing_public,
          receiving_public, certificate_created_at, signature, created_at)
        VALUES (?, 1, 'S', 'R', 0, 'X', 0)`,
      )
      .run(id)
    sqlite.db
      .prepare(
        `INSERT INTO passkey (id, public_key, user_id, credential_id, counter,
          device_type, backed_up) VALUES (?, 'pk', ?, ?, 0, 'multiDevice', 1)`,
      )
      .run(`p-${id}`, id, credential)
  }
})

const call = (
  credential: string,
  method = 'GET',
  body?: unknown,
  user = 'owner',
) =>
  app.request(
    `/api/v1/keys/me/passkey/${credential}`,
    {
      method,
      headers: {
        'X-Test-User': user,
        'X-Expected-User': user,
        'Content-Type': 'application/json',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  )

describe('keys wrapped by a passkey', () => {
  it('stores and returns a row for the user’s own passkey', async () => {
    expect((await call(MINE)).status).toBe(404)
    expect((await call(MINE, 'PUT', row)).status).toBe(200)
    expect(await (await call(MINE)).json()).toEqual(row)
    // Replaced, not added, when wrapped again.
    const again = { ...row, nonce: 'C'.repeat(32) }
    expect((await call(MINE, 'PUT', again)).status).toBe(200)
    expect(await (await call(MINE)).json()).toEqual(again)
  })

  it('refuses another user’s passkey and stale key versions', async () => {
    expect((await call(THEIRS, 'PUT', row)).status).toBe(404)
    expect((await call(MINE, 'PUT', { ...row, keyVersion: '2' })).status).toBe(
      409,
    )
    await call(MINE, 'PUT', row)
    expect((await call(MINE, 'GET', undefined, 'other')).status).toBe(404)
  })

  it('stops returning the row once the passkey is removed', async () => {
    await call(MINE, 'PUT', row)
    sqlite.db.prepare(`DELETE FROM passkey WHERE id = 'p-owner'`).run()
    expect((await call(MINE)).status).toBe(404)
  })
})
