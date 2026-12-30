import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// The devices' hold against a real SQLite database with every migration.
// The session is read from a test header.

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

function call(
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
    '/api/v1/control',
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

const read = async (user: string) =>
  (await call({ user })).json<{ controlled: boolean; changedAt: number }>()

const put = (user: string, controlled: unknown, origin?: string | null) =>
  call({ method: 'PUT', user, body: { controlled }, origin })

beforeEach(() => {
  sqlite = sqliteD1()
  env = {
    DB: sqlite.d1,
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    BETTER_AUTH_SECRET: 'test secret',
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
  }
  for (const id of ['owner', 'member'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
})

describe('the devices’ hold', () => {
  it('starts free, never set', async () => {
    expect(await read('owner')).toEqual({ controlled: false, changedAt: 0 })
  })

  it('holds and frees, each user their own', async () => {
    const held = await put('owner', true)
    expect(held.status).toBe(200)
    const after = await read('owner')
    expect(after.controlled).toBe(true)
    expect(after.changedAt).toBeGreaterThan(0)
    expect((await read('member')).controlled).toBe(false)

    await put('owner', false)
    expect((await read('owner')).controlled).toBe(false)
  })

  it('makes every press a newer change, the same value too', async () => {
    const first = await (await put('owner', true)).json<{ changedAt: number }>()
    const again = await (await put('owner', true)).json<{ changedAt: number }>()
    expect(again.changedAt).toBeGreaterThan(first.changedAt)
    expect((await read('owner')).changedAt).toBe(again.changedAt)
  })

  it('frees from a covering screen only the hold it covered for', async () => {
    const covered = await (
      await put('owner', true)
    ).json<{ changedAt: number }>()
    // A newer 制御する lands before the late 解除する: it stays.
    const newer = await (await put('owner', true)).json<{ changedAt: number }>()
    const late = await call({
      method: 'PUT',
      user: 'owner',
      body: { controlled: false, ifChangedAt: covered.changedAt },
    })
    expect(await late.json()).toEqual({
      controlled: true,
      changedAt: newer.changedAt,
    })
    // The hold it covered for is freed.
    const freed = await call({
      method: 'PUT',
      user: 'owner',
      body: { controlled: false, ifChangedAt: newer.changedAt },
    })
    const after = await freed.json<{ controlled: boolean; changedAt: number }>()
    expect(after.controlled).toBe(false)
    expect(after.changedAt).toBeGreaterThan(newer.changedAt)
  })

  it('holds only if nothing was pressed since, and says whether it did', async () => {
    const holdIf = async (ifChangedAt: number) =>
      (
        await call({
          method: 'PUT',
          user: 'owner',
          body: { controlled: true, ifChangedAt },
        })
      ).json<{ controlled: boolean; changedAt: number; made: boolean }>()
    // Never pressed: 0. Something else read is not that.
    expect(await holdIf(5)).toEqual({
      controlled: false,
      changedAt: 0,
      made: false,
    })
    const first = await holdIf(0)
    expect(first).toMatchObject({ controlled: true, made: true })
    // Pressed by hand on another device after it was read.
    const byHand = await (
      await put('owner', true)
    ).json<{ changedAt: number }>()
    expect(await holdIf(0)).toMatchObject({ made: false })
    expect(await holdIf(first.changedAt)).toEqual({
      controlled: true,
      changedAt: byHand.changedAt,
      made: false,
    })
    // Made anew: the one before no longer frees it.
    const anew = await holdIf(byHand.changedAt)
    expect(anew.made).toBe(true)
    expect(anew.changedAt).toBeGreaterThan(byHand.changedAt)
    expect(await read('owner')).toEqual({
      controlled: true,
      changedAt: anew.changedAt,
    })
  })

  it('answers no one signed out, and no change from elsewhere', async () => {
    expect((await call()).status).toBe(401)
    expect((await put('owner', true, 'https://evil.example')).status).toBe(403)
    expect((await put('owner', true, null)).status).toBe(403)
    expect((await put('owner', 'yes')).status).toBe(400)
    expect((await read('owner')).controlled).toBe(false)
  })

  it('registers a device for its last user', async () => {
    const device = 'ab'.repeat(32)
    const register = (user: string, token: unknown) =>
      app.request(
        '/api/v1/control/devices',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Test-User': user,
            'X-Expected-User': user,
            Origin: WEB,
          },
          body: JSON.stringify({ token }),
        },
        env,
      )
    expect((await register('owner', device)).status).toBe(200)
    expect((await register('member', device)).status).toBe(200)
    expect(sqlite.db.prepare(`SELECT user_id FROM push_device`).all()).toEqual([
      { user_id: 'member' },
    ])
    expect((await register('owner', 'not a token')).status).toBe(400)
  })

  it('passes おやすみ and おはよう on without keeping them', async () => {
    const press = (body: unknown, origin?: string | null) =>
      app.request(
        '/api/v1/control/sleep',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Test-User': 'owner',
            'X-Expected-User': 'owner',
            ...(origin === null ? {} : { Origin: origin ?? WEB }),
          },
          body: JSON.stringify(body),
        },
        env,
      )
    const tables = () =>
      sqlite.db.prepare(`SELECT COUNT(*) AS n FROM device_control`).get() as {
        n: number
      }
    expect((await press({ asleep: true, at: 1_800_000_000_000 })).status).toBe(
      200,
    )
    expect((await press({ asleep: false, at: 1 })).status).toBe(200)
    expect(tables().n).toBe(0)
    expect((await press({ asleep: 'yes', at: 1 })).status).toBe(400)
    expect((await press({ asleep: true })).status).toBe(400)
    expect((await press({ asleep: true, at: 1 }, null)).status).toBe(403)
  })

  it('is never cached', async () => {
    const response = await call({ user: 'owner' })
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })
})
