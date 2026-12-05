import { beforeEach, expect, it, vi } from 'vitest'
import { createAccount, createStore, loadSodium } from '@shizuku86/e2ee'

import type * as AuthModule from './auth'
import app from './index'
import { storeMoved } from './testing/moved'
import { sqliteD1 } from './testing/sqlite-d1'
// The browser's encrypted sleep records and their move, run here against
// the real API with real libsodium.
import { createSealedSleep } from '../../web/src/lib/sealed-sleep'
import type { SleepView } from '../../web/src/lib/sealed-sleep'
import { moveSleep } from '../../web/src/lib/sealed-sleep-move'

// Once a user's sleep records moved to encrypted storage
// (docs/e2ee-design.md stage 6), the plaintext records API refuses them;
// the settings move too (docs/e2ee-design.md 5.1.6).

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
    `/api/v1/sleep${path}`,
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
    count: number
    latest: number
    revision: number
  }>()

it('moves only over the records read, then refuses the plaintext records', async () => {
  const created = await call('', 'POST', {
    sleptAt: '2026-12-01T23:00:00+09:00',
  })
  expect(created.status).toBe(201)
  const before = await state()
  expect(before).toMatchObject({ sealed: false, audienceId: null, count: 1 })

  // A record changed after the move read them: the move must read again.
  const { id } = await created.json<{ id: string }>()
  expect(
    (
      await call(`/${id}`, 'PATCH', {
        sleptAt: '2026-12-01T23:30:00+09:00',
        wokeAt: null,
      })
    ).status,
  ).toBe(200)
  const raced = await call('/sealed', 'POST', {
    audienceId: AUDIENCE,
    count: before.count,
    latest: before.latest,
    revision: before.revision,
  })
  expect(raced.status).toBe(409)
  expect((await state()).sealed).toBe(false)

  const now = await state()
  storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'sleep_record', kind: 6 }])
  const moved = await call('/sealed', 'POST', {
    audienceId: AUDIENCE,
    count: now.count,
    latest: now.latest,
    revision: now.revision,
  })
  expect(moved.status).toBe(204)
  expect(await state()).toMatchObject({ sealed: true, audienceId: AUDIENCE })
  // The plaintext records are gone with the move.
  expect(
    sqlite.db
      .prepare(`SELECT COUNT(*) AS n FROM sleep_record WHERE user_id = 'owner'`)
      .get(),
  ).toEqual({ n: 0 })

  for (const [path, method, body] of [
    ['', 'GET'],
    ['', 'POST', { sleptAt: '2026-12-02T23:00:00Z' }],
    ['/wake', 'POST', { wokeAt: '2026-12-03T07:00:00Z' }],
    [`/${id}`, 'GET'],
    [`/${id}`, 'PATCH', { sleptAt: '2026-12-01T22:00:00Z', wokeAt: null }],
    [`/${id}`, 'DELETE'],
  ] as const)
    expect((await call(path, method, body)).status).toBe(410)

  // The settings are read once more, to be kept encrypted (5.1.6), then
  // deleted; a plaintext save is refused.
  const mine = { dayStartHour: 4, prompt: false, bedtimeLock: true }
  expect((await call('/settings', 'PUT', mine)).status).toBe(410)
  expect((await call('/settings')).status).toBe(200)
  // Read for another user (signed in meanwhile): refused.
  expect(
    (await call('/settings', 'GET', undefined, { expectedUser: 'other' }))
      .status,
  ).toBe(409)
  expect(
    (await call('/settings', 'DELETE', undefined, { expectedUser: null }))
      .status,
  ).toBe(400)
  expect((await call('/settings', 'DELETE')).status).toBe(204)
  expect(await (await call('/settings')).json()).toEqual({
    dayStartHour: 5,
    prompt: true,
    bedtimeLock: false,
  })
  // Another user is not affected.
  expect((await call('/settings', 'PUT', mine, { user: 'other' })).status).toBe(
    200,
  )
  expect((await call('', 'GET', undefined, { user: 'other' })).status).toBe(200)
  expect((await state('other')).sealed).toBe(false)
})

it('records the move only for the user it was prepared for, once', async () => {
  const { count, latest, revision } = await state()
  const body = { audienceId: AUDIENCE, count, latest, revision }
  storeMoved(sqlite.db, 'owner', AUDIENCE, [])
  expect(
    (await call('/sealed', 'POST', body, { expectedUser: null })).status,
  ).toBe(400)
  expect(
    (await call('/sealed', 'POST', body, { expectedUser: 'other' })).status,
  ).toBe(409)
  expect((await call('/sealed', 'POST', body)).status).toBe(204)
  // Another audience later does not replace the recorded one.
  expect(
    (
      await call('/sealed', 'POST', {
        ...body,
        audienceId: '99999999-2222-4333-8444-555555555555',
      })
    ).status,
  ).toBe(409)
  expect((await state()).audienceId).toBe(AUDIENCE)
  expect(
    (await call('/sealed', 'POST', { ...body, audienceId: 'not-an-id' }))
      .status,
  ).toBe(400)
})

it('moves the records into encrypted storage and serves them from there', async () => {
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

  for (const body of [
    {
      sleptAt: '2026-11-30T23:00:00+09:00',
      wokeAt: '2026-12-01T07:00:00+09:00',
    },
    { sleptAt: '2026-12-01T23:30:00+09:00' },
  ])
    expect((await call('', 'POST', body)).status).toBe(201)
  const plain = await (await call('?limit=100')).json<SleepView[]>()

  const audienceId = await moveSleep({
    store,
    state: state,
    page: async (offset) =>
      (await call(`?limit=100&offset=${offset}`)).json<SleepView[]>(),
    audience: () => store.createAudience(),
    markSealed: async (move) =>
      (await call('/sealed', 'POST', move)).status === 204,
  })
  expect(await state()).toMatchObject({ sealed: true, audienceId })
  expect((await call('')).status).toBe(410)

  // Opened again (another tab): the same records, and おはよう ends the night.
  const sleep = createSealedSleep({ store, audienceId })
  expect((await sleep.request('GET', '?limit=50')).json).toEqual(plain)
  const pressed = await sleep.request('POST', '/wake', {
    wokeAt: '2026-12-02T07:00:00+09:00',
  })
  expect(pressed).toMatchObject({
    status: 200,
    json: { kind: 'completed', record: { id: plain[0].id } },
  })
  const again = createSealedSleep({ store, audienceId })
  expect(
    ((await again.request('GET', '')).json as SleepView[])[0]?.wokeAt,
  ).toBe('2026-12-01T22:00:00.000Z')
  // Nothing readable on the server.
  const stored = sqlite.db
    .prepare('SELECT ciphertext FROM sealed_item')
    .all() as { ciphertext: string }[]
  expect(stored.length).toBe(2)
  for (const row of stored) expect(row.ciphertext).not.toContain('2026')
})

it('notices a change made within the same millisecond, and deletes nothing', async () => {
  vi.useFakeTimers({
    now: Date.parse('2026-12-06T00:00:00Z'),
    toFake: ['Date'],
  })
  try {
    const first = await (
      await call('', 'POST', { sleptAt: '2026-12-01T23:00:00+09:00' })
    ).json<{ id: string }>()
    await call('', 'POST', { sleptAt: '2026-12-02T23:00:00+09:00' })
    const read = await state()
    // The older record changes without its time moving (a change made
    // by hand, or within the same millisecond): the revision still rises.
    sqlite.db
      .prepare(
        `UPDATE sleep_record SET slept_at = '2026-12-01T13:00:00.000Z' WHERE id = ?`,
      )
      .run(first.id)
    const after = await state()
    expect(after).toMatchObject({ count: read.count, latest: read.latest })
    expect(after.revision).toBeGreaterThan(read.revision)
    expect(
      (
        await call('/sealed', 'POST', {
          audienceId: AUDIENCE,
          count: read.count,
          latest: read.latest,
          revision: read.revision,
        })
      ).status,
    ).toBe(409)
    expect(
      sqlite.db
        .prepare(
          `SELECT COUNT(*) AS n FROM sleep_record WHERE user_id = 'owner'`,
        )
        .get(),
    ).toEqual({ n: 2 })
  } finally {
    vi.useRealTimers()
  }
})
