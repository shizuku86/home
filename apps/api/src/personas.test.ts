import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAccount, createStore, loadSodium } from '@shizuku86/e2ee'
import type { Sodium, Store } from '@shizuku86/e2ee'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// Personas (docs/accounts-design.md A2): a user adds personas with keys of
// their own, and acts as one with `X-Persona`. Others see the persona
// only, never the user behind it.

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

const web = 'https://home.example.test'
const second = '11111111-1111-4111-8111-111111111111'
const third = '22222222-2222-4222-8222-222222222222'
let sodium: Sodium
let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>

beforeAll(async () => {
  sodium = await loadSodium()
})

beforeEach(() => {
  sqlite = sqliteD1()
  env = { DB: sqlite.d1, WEB_ORIGIN: web, API_ORIGIN: 'https://api.test' }
  for (const id of ['owner', 'friend'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
})

function call(
  path: string,
  options: {
    method?: string
    user?: string
    persona?: string
    json?: unknown
  } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {}
  if (options.user) headers['X-Test-User'] = options.user
  if (options.user && method !== 'GET') {
    headers['X-Expected-User'] = options.user
    headers.Origin = web
  }
  if (options.persona) headers['X-Persona'] = options.persona
  if (options.json !== undefined) headers['Content-Type'] = 'application/json'
  return app.request(
    `/api/v1${path}`,
    {
      method,
      headers,
      body:
        options.json === undefined ? undefined : JSON.stringify(options.json),
    },
    env,
  )
}

// Made once per ID, so the keys a test publishes are the ones it uses.
const made = new Map<string, ReturnType<typeof make>>()
const keysOf = (id: string) => {
  if (!made.has(id)) made.set(id, make(id))
  return made.get(id)!
}

function make(id: string) {
  const account = createAccount(sodium, id, `${id} password`, new Date(0))
  const { signingPublicKey, receivingPublicKey, createdAt, signature } =
    account.wire
  return {
    account,
    key: { signingPublicKey, receivingPublicKey, createdAt, signature },
  }
}

const addPersona = (id: string, handle: string, user = 'owner') =>
  call('/personas', {
    method: 'POST',
    user,
    json: { id, name: `顔 ${handle}`, handle, key: keysOf(id).key },
  })

describe('personas', () => {
  it('adds a persona with its keys, lists it after the first, and deletes it', async () => {
    expect((await addPersona(second, 'work_1')).status).toBe(201)
    const list = await (
      await call('/personas', { user: 'owner' })
    ).json<{
      personas: { id: string; handle: string; first: boolean }[]
    }>()
    expect(list.personas.map((p) => [p.id, p.handle, p.first])).toEqual([
      // A new user's first persona is given a random ID.
      ['owner', expect.stringMatching(/^u[0-9a-f]{10}$/), true],
      [second, 'work_1', false],
    ])
    expect(
      sqlite.db
        .prepare(`SELECT COUNT(*) AS n FROM user_key WHERE user_id = ?`)
        .get(second),
    ).toEqual({ n: 1 })
    // Others' personas are not listed.
    expect(
      (
        await (
          await call('/personas', { user: 'friend' })
        ).json<{
          personas: unknown[]
        }>()
      ).personas,
    ).toHaveLength(1)

    expect(
      (await call(`/personas/owner`, { method: 'DELETE', user: 'owner' }))
        .status,
    ).toBe(403)
    expect(
      (await call(`/personas/${second}`, { method: 'DELETE', user: 'friend' }))
        .status,
    ).toBe(404)
    expect(
      (await call(`/personas/${second}`, { method: 'DELETE', user: 'owner' }))
        .status,
    ).toBe(200)
    expect(
      sqlite.db.prepare(`SELECT COUNT(*) AS n FROM user_key`).get(),
    ).toEqual({ n: 0 })
  })

  it('takes handles of 3 to 20 lowercase letters, digits or _, each once', async () => {
    for (const bad of ['ab', 'a'.repeat(21), 'Work', 'ワーク', 'a-b'])
      expect((await addPersona(second, bad)).status).toBe(400)
    expect((await addPersona(second, 'a'.repeat(20))).status).toBe(201)
    expect((await addPersona(third, 'a'.repeat(20), 'friend')).status).toBe(409)
    // The first persona takes one too, and changes it; the old one is free.
    const put = (id: string, handle: string, user = 'owner') =>
      call(`/personas/${id}/handle`, { method: 'PUT', user, json: { handle } })
    expect((await put('owner', 'a'.repeat(20))).status).toBe(409)
    expect((await put('owner', 'shizuku')).status).toBe(200)
    expect((await put('owner', 'shizuku86')).status).toBe(200)
    expect((await put('friend', 'shizuku', 'friend')).status).toBe(200)
    expect((await put('friend', 'NG', 'friend')).status).toBe(400)
    // Not another user's persona.
    expect((await put(second, 'mine', 'friend')).status).toBe(404)
  })

  it('keeps to five personas per user, and the name rules of profiles', async () => {
    const ids = [1, 2, 3, 4, 5].map(
      (n) => `0000000${n}-0000-4000-8000-000000000000`,
    )
    for (const [n, id] of ids.slice(0, 4).entries())
      expect((await addPersona(id, `face_${n}`)).status).toBe(201)
    expect((await addPersona(ids[4], 'face_9')).status).toBe(403)
    expect(
      (
        await call('/personas', {
          method: 'POST',
          user: 'friend',
          json: {
            id: second,
            name: '  ',
            handle: 'blank',
            key: keysOf(second).key,
          },
        })
      ).status,
    ).toBe(400)
  })

  it('refuses to act as a persona that is not the user’s', async () => {
    await addPersona(second, 'work')
    for (const path of ['/audiences', '/follows/people'])
      expect(
        (await call(path, { user: 'friend', persona: second })).status,
      ).toBe(403)
    expect(
      (await call('/audiences', { user: 'owner', persona: second })).status,
    ).toBe(200)
  })
})

describe('acting as a persona', () => {
  function storeOf(user: string, persona: string, vault: object): Store {
    const { account } = keysOf(persona)
    let held = { schema: 1, ...vault }
    return createStore({
      sodium,
      authUserId: persona,
      secrets: account.secrets,
      signingPublicKey: account.wire.signingPublicKey,
      readVault: () => held,
      updateVault: async (change) => {
        const next = change(structuredClone(held))
        if (next) held = next
        return held
      },
      checkpoints: { get: () => 0n, raise: () => undefined },
      transport: {
        request: async (path, init = {}) => {
          const method = init.method ?? 'GET'
          const response = await call(path, {
            method,
            user,
            persona: user === persona ? undefined : persona,
            json: init.body,
          })
          return { status: response.status, json: await response.json() }
        },
      },
    })
  }

  it('shares as the persona: followers see it, never the user behind it', async () => {
    const persona = keysOf(second)
    const friendKeys = keysOf('friend')
    expect(
      (
        await call('/personas', {
          method: 'POST',
          user: 'owner',
          json: { id: second, name: '仕事', handle: 'work', key: persona.key },
        })
      ).status,
    ).toBe(201)
    sqlite.db
      .prepare(
        `INSERT INTO user_key (user_id, key_version, signing_public,
          receiving_public, certificate_created_at, signature, created_at)
        VALUES ('friend', 1, ?, ?, ?, ?, 0)`,
      )
      .run(
        friendKeys.key.signingPublicKey,
        friendKeys.key.receivingPublicKey,
        Number(friendKeys.key.createdAt),
        friendKeys.key.signature,
      )

    // The friend sees two people, not knowing they are one; the owner sees
    // neither of their own.
    const people = async (user: string) =>
      (
        await (
          await call('/follows/people', { user })
        ).json<{
          people: { id: string }[]
        }>()
      ).people.map((p) => p.id)
    expect((await people('friend')).sort()).toEqual([second, 'owner'].sort())
    expect(await people('owner')).toEqual(['friend'])
    expect(
      (
        await call('/follows/following/friend', {
          method: 'PUT',
          user: 'owner',
          persona: second,
        })
      ).status,
    ).toBe(200)
    // Not one's own other persona.
    await call(`/follows/following/${second}`, { method: 'PUT', user: 'owner' })
    expect(
      sqlite.db.prepare(`SELECT follower_id, followee_id FROM follow`).all(),
    ).toEqual([{ follower_id: second, followee_id: 'friend' }])

    // The friend follows the persona, accepted.
    sqlite.db
      .prepare(`INSERT INTO follow VALUES ('friend', ?, 2, 0, 0)`)
      .run(second)
    const work = storeOf('owner', second, {})
    const friend = storeOf('friend', 'friend', {})
    await work.pinContact('friend', 'friend', {
      keyVersion: '1',
      ...friendKeys.key,
    })
    await friend.pinContact(second, '仕事', { keyVersion: '1', ...persona.key })
    const audience = await work.followersAudience()
    await work.writeItem({ audienceId: audience, kind: 1, json: '{"a":1}' })
    await work.addMember(audience, 'friend')

    expect((await friend.readAudience(audience)).items).toHaveLength(1)
    // Stored under the user; served as the persona.
    expect(
      sqlite.db
        .prepare(`SELECT owner_id, persona_id FROM audience WHERE id = ?`)
        .get(audience),
    ).toEqual({ owner_id: 'owner', persona_id: second })
    const served = JSON.stringify([
      await (await call('/audiences', { user: 'friend' })).json(),
      await (
        await call(`/audiences/${audience}/content`, { user: 'friend' })
      ).json(),
    ])
    expect(served).toContain(second)
    expect(served).not.toContain('"owner"')

    // Without the header, the owner acts as the first persona, which does
    // not own the persona's audience.
    const first = await (
      await call('/audiences', { user: 'owner' })
    ).json<{
      audiences: unknown[]
    }>()
    expect(first.audiences).toEqual([])
  })
})
