import { beforeEach, expect, it, vi } from 'vitest'
import { createAccount, createStore, loadSodium } from '@shizuku86/e2ee'

import type * as AuthModule from './auth'
import app from './index'
import { storeMoved } from './testing/moved'
import { sqliteD1 } from './testing/sqlite-d1'
// The browser's encrypted items and their move, run here against the real
// API with real libsodium.
import { createSealedItems } from '../../web/src/lib/sealed-items'
import type { ItemView } from '../../web/src/lib/sealed-items'
import { moveItems } from '../../web/src/lib/sealed-items-move'

// Once a user's items moved to encrypted storage (docs/e2ee-design.md
// stage 8), the plaintext items API refuses them.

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

const AUDIENCE = '11111111-2222-4333-8444-555555555555'
let env: Record<string, unknown>
let sqlite: ReturnType<typeof sqliteD1>

beforeEach(() => {
  sqlite = sqliteD1()
  for (const id of ['owner', 'other'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  env = { DB: sqlite.d1 }
})

const call = (
  path: string,
  method = 'GET',
  body?: unknown,
  {
    user = 'owner',
    expectedUser = user,
  }: { user?: string; expectedUser?: string | null } = {},
) =>
  app.request(
    `/api/v1/items${path}`,
    {
      method,
      headers: {
        'X-Test-User': user,
        'Content-Type': 'application/json',
        ...(expectedUser ? { 'X-Expected-User': expectedUser } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  )

const state = async (user = 'owner') =>
  (await call('/sealed', 'GET', undefined, { user })).json<{
    sealed: boolean
    audienceId: string | null
    revision: number
  }>()

const towel = {
  name: 'バスタオル',
  category: 'タオル',
  startedAt: '2026-10-26T09:00:00+09:00',
  lifetimeDays: 30,
  reminderLeadDays: 7,
}

it("moves only over the items read and into the user's audience, then refuses the plaintext items", async () => {
  const created = await call('', 'POST', towel)
  expect(created.status).toBe(201)
  const { id } = await created.json<{ id: string }>()
  const before = await state()
  expect(before).toMatchObject({ sealed: false, audienceId: null })

  // Nothing stored in the audience yet: the move is refused.
  const move = { audienceId: AUDIENCE, revision: before.revision }
  expect((await call('/sealed', 'POST', move)).status).toBe(409)

  // An item changed after the move read them: the move must read again.
  storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'tracked_item', kind: 7 }])
  expect((await call(`/${id}`, 'PATCH', { notes: 'changed' })).status).toBe(200)
  expect((await call('/sealed', 'POST', move)).status).toBe(409)

  // Another user, or no named user, records nothing.
  const now = { audienceId: AUDIENCE, revision: (await state()).revision }
  expect(
    (await call('/sealed', 'POST', now, { expectedUser: 'other' })).status,
  ).toBe(400)
  expect(
    (await call('/sealed', 'POST', now, { expectedUser: null })).status,
  ).toBe(400)
  // Signed in as another user: not their audience, nothing recorded.
  expect((await call('/sealed', 'POST', now, { user: 'other' })).status).toBe(
    409,
  )
  expect((await state('other')).sealed).toBe(false)

  expect((await call('/sealed', 'POST', now)).status).toBe(204)
  expect(await state()).toMatchObject({ sealed: true, audienceId: AUDIENCE })
  expect(
    sqlite.db.prepare('SELECT COUNT(*) AS n FROM tracked_item').get(),
  ).toEqual({ n: 0 })
  for (const [path, method] of [
    ['', 'GET'],
    ['', 'POST'],
    [`/${id}`, 'GET'],
    [`/${id}`, 'PATCH'],
    [`/${id}`, 'DELETE'],
    [`/${id}/acknowledge`, 'POST'],
  ] as const)
    expect(
      (await call(path, method, method === 'GET' ? undefined : towel)).status,
      `${method} ${path}`,
    ).toBe(410)
  // Another user's items are untouched.
  expect((await call('', 'GET', undefined, { user: 'other' })).status).toBe(200)
})

it('moves the items into encrypted storage and serves them from there', async () => {
  const sodium = await loadSodium()
  const account = createAccount(sodium, 'owner', 'owner password', new Date(0))
  sqlite.db
    .prepare(
      `INSERT INTO user_key (user_id, key_version, signing_public,
        receiving_public, certificate_created_at, signature, created_at)
      VALUES (?, 1, ?, ?, 0, ?, 0)`,
    )
    .run(
      'owner',
      account.wire.signingPublicKey,
      account.wire.receivingPublicKey,
      account.wire.signature,
    )
  let vault: { schema: number; [key: string]: unknown } = { schema: 1 }
  const checkpoints = new Map<string, bigint>()
  const store = createStore({
    sodium,
    authUserId: 'owner',
    secrets: account.secrets,
    signingPublicKey: account.wire.signingPublicKey,
    readVault: () => vault,
    updateVault: async (change) => {
      const next = change(structuredClone(vault))
      if (next) vault = next
      return vault
    },
    checkpoints: {
      get: (key) => checkpoints.get(key) ?? 0n,
      raise: (key, value) => {
        if (value > (checkpoints.get(key) ?? 0n)) checkpoints.set(key, value)
      },
    },
    transport: {
      request: async (path, init = {}) => {
        const response = await app.request(
          `/api/v1${path}`,
          {
            method: init.method ?? 'GET',
            headers: {
              'Content-Type': 'application/json',
              'X-Test-User': 'owner',
              'X-Expected-User': 'owner',
            },
            ...(init.body === undefined
              ? {}
              : { body: JSON.stringify(init.body) }),
          },
          env,
        )
        return { status: response.status, json: await response.json() }
      },
    },
  })

  vi.useFakeTimers({
    now: Date.parse('2026-12-06T00:00:00Z'),
    toFake: ['Date'],
  })
  try {
    for (const body of [
      towel,
      {
        name: '牛乳',
        category: '食品',
        expiresAt: '2026-12-01T23:59:59+09:00',
        notes: '冷蔵庫',
      },
      { name: '歯ブラシ', status: 'consumed' },
    ])
      expect((await call('', 'POST', body)).status).toBe(201)
    const plain = await (await call('?limit=100')).json<ItemView[]>()
    const due = await (await call('?due=true')).json<ItemView[]>()
    expect(due.map((i) => i.name)).toEqual(['バスタオル', '牛乳'])

    const audienceId = await moveItems({
      store,
      state,
      page: async (offset) =>
        (await call(`?limit=100&offset=${offset}`)).json<ItemView[]>(),
      audience: () => store.createAudience(),
      markSealed: async (move) =>
        (await call('/sealed', 'POST', move)).status === 204,
    })
    expect(await state()).toMatchObject({ sealed: true, audienceId })

    // Opened again (another tab): the same answers as the plaintext API.
    const items = createSealedItems({ store, audienceId })
    expect((await items.request('GET', '?limit=100')).json).toEqual(plain)
    expect((await items.request('GET', '?due=true')).json).toEqual(due)
    expect((await items.request('GET', '?status=consumed')).json).toMatchObject(
      [{ name: '歯ブラシ' }],
    )
    const milk = plain.find((i) => i.name === '牛乳')!
    const acked = await items.request('POST', `/${milk.id}/acknowledge`)
    expect(acked).toMatchObject({
      status: 200,
      json: { notifiedAt: '2026-12-06T00:00:00.000Z' },
    })
    expect((await items.request('GET', '?due=true')).json).toMatchObject([
      { name: 'バスタオル' },
    ])
    // A new schedule asks again.
    const patched = await items.request('PATCH', `/${milk.id}`, {
      expiresAt: '2026-12-03T23:59:59+09:00',
    })
    expect(patched).toMatchObject({ status: 200, json: { notifiedAt: null } })
    expect(
      await items.request('PATCH', `/${milk.id}`, { lifetimeDays: 3 }),
    ).toMatchObject({ status: 400 })
    expect(await items.request('PATCH', `/${milk.id}`, {})).toMatchObject({
      status: 400,
    })
    expect(
      await items.request('POST', '', { name: 'x', unknown: 1 }),
    ).toMatchObject({ status: 400 })
    expect(await items.request('DELETE', `/${milk.id}`)).toEqual({
      status: 204,
      json: undefined,
    })
    const again = createSealedItems({ store, audienceId })
    expect(
      ((await again.request('GET', '')).json as ItemView[]).map((i) => i.name),
    ).toEqual(['バスタオル', '歯ブラシ'])
    // Nothing readable on the server.
    const stored = sqlite.db
      .prepare('SELECT ciphertext FROM sealed_item WHERE state = 1')
      .all() as { ciphertext: string }[]
    expect(stored.length).toBe(2)
    for (const row of stored) expect(row.ciphertext).not.toContain('2026')
  } finally {
    vi.useRealTimers()
  }
})

it('adds no plaintext row once moved, even from a request that checked before', async () => {
  storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'tracked_item', kind: 7 }])
  const { revision } = await state()
  expect(
    (await call('/sealed', 'POST', { audienceId: AUDIENCE, revision })).status,
  ).toBe(204)
  // As the INSERT of a request that found the items not moved yet.
  expect(() =>
    sqlite.db
      .prepare(
        `INSERT INTO tracked_item (id, user_id, name, reminder_lead_days,
           status, created_at, updated_at)
         VALUES ('late', 'owner', 'x', 0, 'active', 0, 0)`,
      )
      .run(),
  ).toThrow(/moved to encrypted storage/)
  // Another user still adds theirs.
  expect((await call('', 'POST', towel, { user: 'other' })).status).toBe(201)
})
