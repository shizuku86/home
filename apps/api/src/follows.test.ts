import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// The follow API against a real SQLite database with every migration; the
// session is read from a test header.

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

let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>

function addUser(id: string, name: string) {
  sqlite.db
    .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
    .run(id, name, `${id}@example.invalid`)
  sqlite.db
    .prepare(
      `INSERT INTO user_key (user_id, key_version, signing_public,
        receiving_public, certificate_created_at, signature, created_at)
      VALUES (?, 1, ?, ?, 5, ?, 1)`,
    )
    .run(id, `sign-${id}`, `recv-${id}`, `sig-${id}`)
}

function call(
  path: string,
  options: { method?: string; user?: string; expected?: string } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {}
  if (options.user) {
    headers['X-Test-User'] = options.user
    if (method !== 'GET')
      headers['X-Expected-User'] = options.expected ?? options.user
  }
  return app.request(`/api/v1/follows${path}`, { method, headers }, env)
}

async function people(user: string) {
  const response = await call('/people', { user })
  return (
    await response.json<{
      people: { id: string; following: string; follower: string }[]
    }>()
  ).people.map((p) => [p.id, p.following, p.follower])
}

beforeEach(() => {
  sqlite = sqliteD1()
  env = {
    DB: sqlite.d1,
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    BETTER_AUTH_SECRET: 'test secret',
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
  }
  addUser('owner', 'Owner')
  addUser('friend', 'Friend')
  addUser('other', 'Other')
})

describe('following', () => {
  it('lists everyone else with how they follow each other', async () => {
    expect(await people('owner')).toEqual([
      ['friend', 'none', 'none'],
      ['other', 'none', 'none'],
    ])
    expect((await call('/people')).status).toBe(401)
  })

  it('gives the ID each is shown by', async () => {
    sqlite.db
      .prepare(`UPDATE persona SET handle = 'friend_1' WHERE id = 'friend'`)
      .run()
    const response = await call('/people', { user: 'owner' })
    const { people: list } = await response.json<{
      people: { id: string; handle: string }[]
    }>()
    expect(list.find((p) => p.id === 'friend')?.handle).toBe('friend_1')
  })

  it('asks, is accepted, and can stop', async () => {
    expect(
      (await call('/following/owner', { method: 'PUT', user: 'friend' }))
        .status,
    ).toBe(200)
    // Asking twice changes nothing.
    await call('/following/owner', { method: 'PUT', user: 'friend' })
    expect(await people('friend')).toEqual([
      ['other', 'none', 'none'],
      ['owner', 'asked', 'none'],
    ])
    expect(await people('owner')).toContainEqual(['friend', 'none', 'asked'])

    expect(
      (await call('/followers/friend', { method: 'PUT', user: 'owner' }))
        .status,
    ).toBe(200)
    expect(await people('friend')).toContainEqual(['owner', 'accepted', 'none'])
    // Accepting again is fine; accepting someone who did not ask is not.
    expect(
      (await call('/followers/friend', { method: 'PUT', user: 'owner' }))
        .status,
    ).toBe(200)
    expect(
      (await call('/followers/other', { method: 'PUT', user: 'owner' })).status,
    ).toBe(404)

    await call('/following/owner', { method: 'DELETE', user: 'friend' })
    expect(await people('owner')).toContainEqual(['friend', 'none', 'none'])
  })

  it('refuses following oneself, unknown people and stale tabs', async () => {
    expect(
      (await call('/following/owner', { method: 'PUT', user: 'owner' })).status,
    ).toBe(400)
    expect(
      (await call('/following/nobody', { method: 'PUT', user: 'owner' }))
        .status,
    ).toBe(404)
    expect(
      (
        await call('/following/friend', {
          method: 'PUT',
          user: 'owner',
          expected: 'other',
        })
      ).status,
    ).toBe(409)
  })

  it('takes back the grants when a follow ends, from either side', async () => {
    sqlite.db.exec(`
      INSERT INTO audience (id, owner_id, version, write_epoch,
        readable_epochs, statement, signature, created_at, updated_at)
      VALUES ('a', 'owner', 1, 1, '1', 's', 'g', 0, 0),
        ('b', 'other', 1, 1, '1', 's', 'g', 0, 0);
      INSERT INTO follow VALUES ('friend', 'owner', 2, 0, 0),
        ('friend', 'other', 2, 0, 0);
      INSERT INTO audience_member (audience_id, epoch, member_id, wrapped_key,
        signature, created_at) VALUES ('a', 1, 'friend', 'k', 's', 0),
        ('b', 1, 'friend', 'k', 's', 0);
    `)
    const members = () =>
      sqlite.db
        .prepare(`SELECT audience_id FROM audience_member ORDER BY 1`)
        .all()
        .map((row) => (row as { audience_id: string }).audience_id)
    await call('/followers/friend', { method: 'DELETE', user: 'owner' })
    expect(members()).toEqual(['b'])
    await call('/following/other', { method: 'DELETE', user: 'friend' })
    expect(members()).toEqual([])
  })

  it('hands out the current public keys', async () => {
    const response = await call('/people/friend/key', { user: 'owner' })
    expect(await response.json()).toEqual({
      keyVersion: '1',
      signingPublicKey: 'sign-friend',
      receivingPublicKey: 'recv-friend',
      createdAt: '5',
      signature: 'sig-friend',
    })
    expect((await call('/people/nobody/key', { user: 'owner' })).status).toBe(
      404,
    )
  })
})
