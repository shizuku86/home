import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSodium } from '@shizuku86/e2ee'

import type * as AuthModule from './auth'
import app from './index'
import { fromBase64Url, toBase64Url } from './inbox/base64url'
import { sqliteD1 } from './testing/sqlite-d1'

// The inbox (docs/food-inbox.md) against a real SQLite database with every
// migration. The session is read from a test header; the way in is
// reached with the write-only key alone.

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
let limited: (key: string) => boolean
const keys = new Map<
  string,
  { publicKey: Uint8Array; privateKey: Uint8Array }
>()

function own(path: string, user: string, method = 'GET') {
  const headers: Record<string, string> = {
    'X-Test-User': user,
    Origin: WEB,
  }
  if (method !== 'GET') headers['X-Expected-User'] = user
  return app.request(`/api/v1/inbox${path}`, { method, headers }, env)
}

function drop(token: string | undefined, sent: unknown, path = '/foods') {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  return app.request(
    `/api/v1/drop${path}`,
    { method: 'POST', headers, body: JSON.stringify(sent) },
    env,
  )
}

async function newToken(user: string) {
  const response = await own('/token', user, 'PUT')
  expect(response.status).toBe(200)
  return (await response.json<{ token: string }>()).token
}

async function opened(user: string, query = '?meals=1') {
  const sodium = await loadSodium()
  const key = keys.get(user)!
  const { items } = await (
    await own(`/items${query}`, user)
  ).json<{
    items: { id: string; keyVersion: number; sealed: string }[]
  }>()
  return items.map((item) => ({
    id: item.id,
    keyVersion: item.keyVersion,
    ...JSON.parse(
      new TextDecoder().decode(
        sodium.crypto_box_seal_open(
          fromBase64Url(item.sealed),
          key.publicKey,
          key.privateKey,
        ),
      ),
    ),
  }))
}

beforeEach(async () => {
  sqlite = sqliteD1()
  limited = () => false
  env = {
    DB: sqlite.d1,
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    BETTER_AUTH_SECRET: 'test secret',
    AUTH_RATE_LIMITER: {
      limit: async ({ key }: { key: string }) => ({ success: !limited(key) }),
    },
  }
  const sodium = await loadSodium()
  for (const id of ['owner', 'member']) {
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
    const key = sodium.crypto_box_keypair()
    keys.set(id, key)
    sqlite.db
      .prepare(
        `INSERT INTO user_key (user_id, key_version, signing_public,
          receiving_public, certificate_created_at, signature, created_at)
        VALUES (?, 1, ?, ?, 5, ?, 1)`,
      )
      .run(id, `sign-${id}`, toBase64Url(key.publicKey), `sig-${id}`)
  }
})

const natto = {
  name: '納豆',
  quantity: 50,
  unit: 'g',
  price: 40,
  nutrients: { energy: 100, protein: 8.25, salt: null },
}

describe('the inbox', () => {
  it('takes a food with the key, sealed so only the user opens it', async () => {
    const token = await newToken('owner')
    expect(token).toMatch(/^hk_[A-Za-z0-9_-]{43}$/)
    const response = await drop(token, natto)
    expect(response.status).toBe(201)
    // The server keeps it sealed: not a word of it in the clear.
    const row = sqlite.db.prepare(`SELECT sealed FROM inbox_item`).get() as {
      sealed: string
    }
    expect(row.sealed).not.toContain('natto')
    expect(atob(row.sealed.replace(/-/g, '+').replace(/_/g, '/'))).not.toMatch(
      /quantity/,
    )
    const [item] = await opened('owner')
    expect(item).toMatchObject({
      keyVersion: 1,
      type: 'food',
      food: {
        name: '納豆',
        quantity: 50,
        unit: 'g',
        price: 40,
        nutrients: { energy: 100, protein: 8.25, salt: null },
      },
    })
    // Another user sees none of it.
    expect(await opened('member')).toEqual([])
  })

  it('rounds amounts to what the app keeps, and says what is wrong', async () => {
    const token = await newToken('owner')
    expect(
      (
        await drop(token, {
          name: ' 麦茶 ',
          quantity: 1.004,
          ml: 500,
          price: 99.6,
          nutrients: { energy: 0.12345, caffeine: 20, water: 499 },
        })
      ).status,
    ).toBe(201)
    expect((await opened('owner'))[0].food).toEqual({
      name: '麦茶',
      quantity: 1,
      unit: '',
      ml: 500,
      price: 100,
      nutrients: { energy: 0.123, caffeine: 20, water: 499 },
    })
    const wrong = await drop(token, { name: '', quantity: -1, extra: 1 })
    expect(wrong.status).toBe(400)
    const { issues } = await wrong.json<{ issues: { path: string }[] }>()
    expect(issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(['name', 'quantity']),
    )
  })

  it('takes a meal, for the day it is in Japan unless another is said', async () => {
    vi.useFakeTimers({
      now: Date.parse('2026-12-27T16:00:00Z'),
      toFake: ['Date'],
    })
    try {
      const token = await newToken('owner')
      const meal = (sent: object) => drop(token, sent, '/meals')
      const foods = [
        { name: '納豆' },
        { name: 'ご飯', quantity: 150, unit: 'g' },
      ]
      const today = await meal({ foods, note: '昼食' })
      expect(today.status).toBe(201)
      expect(await today.json()).toMatchObject({ recordedOn: '2026-12-28' })
      expect(await (await meal({ foods, daysAgo: 1 })).json()).toMatchObject({
        recordedOn: '2026-12-27',
      })
      expect(
        await (await meal({ note: 'パン', date: '2026-12-20' })).json(),
      ).toMatchObject({ recordedOn: '2026-12-20' })
      const came = await opened('owner')
      expect(came).toHaveLength(3)
      expect(came).toContainEqual(
        expect.objectContaining({
          type: 'meal',
          meal: { foods, note: '昼食', recordedOn: '2026-12-28' },
        }),
      )
      // Nothing eaten; a day to come, of the wrong year, or not a day.
      for (const wrong of [
        {},
        { foods, date: '2026-12-29' },
        { foods, date: '2025-12-28' },
        { foods, date: '2026-02-30' },
        { foods, date: '2026-12-28', daysAgo: 0 },
      ])
        expect((await meal(wrong)).status).toBe(400)
      expect(
        JSON.stringify(
          await (await meal({ foods, date: '2025-12-28' })).json(),
        ),
      ).toContain('today is 2026-12-28')
      expect((await drop(undefined, { foods }, '/meals')).status).toBe(401)
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives meals only to a page that takes them', async () => {
    const token = await newToken('owner')
    await drop(token, natto)
    await drop(token, { note: 'カレー' }, '/meals')
    const kinds = async (query: string) =>
      (await opened('owner', query)).map(({ type }) => type).sort()
    expect(await kinds('')).toEqual(['food'])
    expect(await kinds('?meals=1')).toEqual(['food', 'meal'])
  })

  it('refuses without a key, with a wrong one, and once it is made anew or given up', async () => {
    expect((await drop(undefined, natto)).status).toBe(401)
    expect((await drop(`hk_${'A'.repeat(43)}`, natto)).status).toBe(401)
    const first = await newToken('owner')
    const second = await newToken('owner')
    expect((await drop(first, natto)).status).toBe(401)
    expect((await drop(second, natto)).status).toBe(201)
    expect(
      (await (await own('/token', 'owner')).json<{ createdAt: number }>())
        .createdAt,
    ).toEqual(expect.any(Number))
    expect((await own('/token', 'owner', 'DELETE')).status).toBe(200)
    expect((await drop(second, natto)).status).toBe(401)
    expect(await (await own('/token', 'owner')).json()).toEqual({
      createdAt: null,
    })
  })

  it('refuses too many at once, and a user without keys', async () => {
    const token = await newToken('owner')
    // By the user's key.
    limited = (key) => key === 'inbox:owner'
    expect((await drop(token, natto)).status).toBe(429)
    // From one address, before any key is looked up: made-up ones too.
    const lookups: string[] = []
    limited = (key) => key.startsWith('inbox-ip:')
    const d1 = env.DB as D1Database
    env.DB = new Proxy(d1, {
      get: (target, name) =>
        name === 'prepare'
          ? (sql: string) => {
              lookups.push(sql)
              return target.prepare(sql)
            }
          : Reflect.get(target, name),
    })
    expect((await drop(`hk_${'A'.repeat(43)}`, natto)).status).toBe(429)
    expect((await drop(token, natto)).status).toBe(429)
    expect(lookups).toEqual([])
    env.DB = d1
    limited = () => false
    sqlite.db.prepare(`DELETE FROM user_key WHERE user_id = 'owner'`).run()
    expect((await drop(token, natto)).status).toBe(409)
  })

  it('holds 200 at most, however many come at once', async () => {
    const token = await newToken('owner')
    const insert = sqlite.db.prepare(
      `INSERT INTO inbox_item (id, user_id, key_version, sealed, created_at)
      VALUES (?, 'owner', 1, 'x', 0)`,
    )
    for (let i = 0; i < 198; i++) insert.run(`old-${i}`)
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => drop(token, natto)),
    )
    expect(answers.map((answer) => answer.status).sort()).toEqual([
      201, 201, 409, 409, 409,
    ])
    expect(
      sqlite.db
        .prepare(`SELECT COUNT(*) AS n FROM inbox_item WHERE user_id = 'owner'`)
        .get(),
    ).toEqual({ n: 200 })
  })

  it('is emptied by its user only, from the web app only', async () => {
    const token = await newToken('owner')
    await drop(token, natto)
    const [item] = await opened('owner')
    // Someone else's delete leaves it.
    await own(`/items/${item.id}`, 'member', 'DELETE')
    expect(await opened('owner')).toHaveLength(1)
    // Not from another page.
    const elsewhere = await app.request(
      `/api/v1/inbox/items/${item.id}`,
      {
        method: 'DELETE',
        headers: { 'X-Test-User': 'owner', 'X-Expected-User': 'owner' },
      },
      env,
    )
    expect(elsewhere.status).toBe(403)
    expect((await own(`/items/${item.id}`, 'owner', 'DELETE')).status).toBe(200)
    expect(await opened('owner')).toEqual([])
    // Nor is the key made without a session.
    expect(
      (await app.request('/api/v1/inbox/token', { method: 'PUT' }, env)).status,
    ).toBe(401)
  })

  it('describes the way in alone, for a GPT to import', async () => {
    const response = await app.request(
      'https://home.example/api/v1/drop/openapi.json',
      {},
      env,
    )
    const doc = await response.json<{
      servers: { url: string }[]
      paths: Record<
        string,
        Record<string, { operationId: string; description: string }>
      >
    }>()
    expect(doc.servers).toEqual([{ url: 'https://home.example/api/v1/drop' }])
    expect(Object.keys(doc.paths)).toEqual(['/foods', '/meals'])
    expect(doc.paths['/foods'].post.operationId).toBe('addFood')
    expect(doc.paths['/meals'].post.operationId).toBe('addMeal')
    // A GPT's action takes no more.
    for (const { post } of Object.values(doc.paths))
      expect(post.description.length).toBeLessThanOrEqual(300)
  })
})
