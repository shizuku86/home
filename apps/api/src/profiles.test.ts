import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// Profiles against a real SQLite database with every migration and an R2
// bucket in memory; the session is read from a test header.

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

const web = 'https://home.example.test'
let sqlite: ReturnType<typeof sqliteD1>
let objects: Map<string, Uint8Array>
let env: Record<string, unknown>

const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
])

function call(
  path: string,
  options: {
    method?: string
    user?: string
    expected?: string
    origin?: string | null
    json?: unknown
    body?: Uint8Array
    persona?: string
  } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {}
  if (options.user) {
    headers['X-Test-User'] = options.user
    if (method !== 'GET')
      headers['X-Expected-User'] = options.expected ?? options.user
  }
  if (method !== 'GET' && options.origin !== null)
    headers.Origin = options.origin ?? web
  if (options.json !== undefined) headers['Content-Type'] = 'application/json'
  if (options.persona) headers['X-Persona'] = options.persona
  return app.request(
    `/api/v1/profiles${path}`,
    {
      method,
      headers,
      body:
        options.json !== undefined
          ? JSON.stringify(options.json)
          : options.body,
    },
    env,
  )
}

beforeEach(() => {
  sqlite = sqliteD1()
  objects = new Map()
  env = {
    DB: sqlite.d1,
    WEB_ORIGIN: web,
    API_ORIGIN: 'https://api.example.test',
    MEDIA: {
      put: async (key: string, value: Uint8Array) => {
        objects.set(key, value)
      },
      get: async (key: string) => {
        const value = objects.get(key)
        return value ? { body: value } : null
      },
      delete: async (key: string) => {
        objects.delete(key)
      },
    },
  }
  for (const [id, name] of [
    ['owner', 'Owner'],
    ['friend', 'Friend'],
  ])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, name, `${id}@example.invalid`)
})

describe('profiles', () => {
  it('saves a name and a self-introduction, shown to everyone', async () => {
    expect(await (await call('/me', { user: 'owner' })).json()).toEqual({
      id: 'owner',
      name: 'Owner',
      bio: '',
      iconUrl: null,
    })
    const saved = await call('/me', {
      method: 'PUT',
      user: 'owner',
      json: {
        name: '  しずく  ',
        bio: 'SFが好き。\r\n\r\n\r\n漫画も\u0007読む。',
      },
    })
    expect(saved.status).toBe(200)
    expect(await (await call('/me', { user: 'owner' })).json()).toMatchObject({
      name: 'しずく',
      bio: 'SFが好き。\n\n漫画も読む。',
    })
    // Others see it in the list of people.
    const people = await app.request(
      '/api/v1/follows/people',
      { headers: { 'X-Test-User': 'friend' } },
      env,
    )
    expect((await people.json<{ people: unknown[] }>()).people).toMatchObject([
      { id: 'owner', name: 'しずく', bio: 'SFが好き。\n\n漫画も読む。' },
    ])
  })

  it('refuses an empty or long name, a long bio, and other origins', async () => {
    const put = (json: unknown, more = {}) =>
      call('/me', { method: 'PUT', user: 'owner', json, ...more })
    expect((await put({ name: '   ' })).status).toBe(400)
    expect((await put({ name: 'あ'.repeat(41) })).status).toBe(400)
    expect((await put({ name: 'あ'.repeat(40) })).status).toBe(200)
    expect((await put({ name: 'a', bio: 'あ'.repeat(401) })).status).toBe(400)
    expect((await put({ name: 'a' }, { origin: null })).status).toBe(403)
    expect(
      (await put({ name: 'a' }, { origin: 'https://evil.example' })).status,
    ).toBe(403)
    expect((await put({ name: 'a' }, { expected: 'friend' })).status).toBe(409)
    expect((await call('/me')).status).toBe(401)
  })

  it('keeps an icon, served to anyone signed in, and removes it', async () => {
    const uploaded = await call('/me/icon', {
      method: 'PUT',
      user: 'owner',
      body: png,
    })
    expect(uploaded.status).toBe(200)
    const { iconUrl } = await uploaded.json<{ iconUrl: string }>()
    expect(iconUrl).toBe(
      'https://api.example.test/api/v1/profiles/owner/icon?v=1',
    )
    const shown = await app.request(
      '/api/v1/profiles/owner/icon?v=1',
      { headers: { 'X-Test-User': 'friend' } },
      env,
    )
    expect(shown.status).toBe(200)
    expect(shown.headers.get('Content-Type')).toBe('image/png')
    expect(shown.headers.get('Cache-Control')).toContain('immutable')
    expect(new Uint8Array(await shown.arrayBuffer())).toEqual(png)
    // An old version is not kept for good.
    await call('/me/icon', { method: 'PUT', user: 'owner', body: png })
    const old = await app.request(
      '/api/v1/profiles/owner/icon?v=1',
      { headers: { 'X-Test-User': 'friend' } },
      env,
    )
    expect(old.headers.get('Cache-Control')).toBe('private, no-cache')
    // Signed out, nothing.
    expect(
      (await app.request('/api/v1/profiles/owner/icon?v=2', {}, env)).status,
    ).toBe(401)

    expect(
      (await call('/me/icon', { method: 'DELETE', user: 'owner' })).status,
    ).toBe(204)
    expect(objects.size).toBe(0)
    expect(
      await (await call('/me', { user: 'owner' })).json<object>(),
    ).toMatchObject({ iconUrl: null })
    expect(
      (
        await app.request(
          '/api/v1/profiles/owner/icon?v=3',
          { headers: { 'X-Test-User': 'friend' } },
          env,
        )
      ).status,
    ).toBe(404)
  })

  it('keeps each icon apart, and leaves nothing behind when saving fails', async () => {
    await call('/me/icon', { method: 'PUT', user: 'owner', body: png })
    const [first] = [...objects.keys()]
    expect(first).toMatch(/^icons\/owner\/[0-9a-f-]{36}$/)
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 9])
    await call('/me/icon', { method: 'PUT', user: 'owner', body: jpeg })
    // The new icon has a key of its own; the old one is gone.
    expect(objects.size).toBe(1)
    expect(objects.has(first)).toBe(false)
    const shown = await app.request(
      '/api/v1/profiles/owner/icon?v=2',
      { headers: { 'X-Test-User': 'friend' } },
      env,
    )
    expect(shown.headers.get('Content-Type')).toBe('image/jpeg')

    // The database fails: the icon stays as it was, and no image is left.
    const kept = [...objects.keys()]
    const db = env.DB as D1Database
    env.DB = {
      ...db,
      prepare: (sql: string) => {
        if (sql.startsWith('UPDATE persona')) throw new Error('D1 failed')
        return db.prepare(sql)
      },
      batch: db.batch.bind(db),
    }
    const failed = await call('/me/icon', {
      method: 'PUT',
      user: 'owner',
      body: png,
    })
    expect(failed.status).toBe(500)
    expect([...objects.keys()]).toEqual(kept)
    env.DB = db

    // Two at once: one wins, and only its image is kept.
    await Promise.all([
      call('/me/icon', { method: 'PUT', user: 'owner', body: png }),
      call('/me/icon', { method: 'PUT', user: 'owner', body: jpeg }),
    ])
    const row = sqlite.db
      .prepare(`SELECT icon_key FROM persona WHERE id = 'owner'`)
      .get() as { icon_key: string }
    expect([...objects.keys()]).toEqual([row.icon_key])
  })

  it('takes only small JPEG, PNG or WebP icons', async () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    )
    expect(
      (await call('/me/icon', { method: 'PUT', user: 'owner', body: svg }))
        .status,
    ).toBe(415)
    const big = new Uint8Array(256 * 1024 + 1)
    big.set(png)
    expect(
      (await call('/me/icon', { method: 'PUT', user: 'owner', body: big }))
        .status,
    ).toBe(413)
    expect(objects.size).toBe(0)
  })
})

describe('personas', () => {
  it('gives each user a first persona with their own ID', () => {
    expect(
      sqlite.db
        .prepare(
          `SELECT id, user_id, name, bio, visibility FROM persona
          ORDER BY id`,
        )
        .all(),
    ).toEqual([
      {
        id: 'friend',
        user_id: 'friend',
        name: 'Friend',
        bio: '',
        visibility: 1,
      },
      { id: 'owner', user_id: 'owner', name: 'Owner', bio: '', visibility: 1 },
    ])
  })

  it('shows the persona, and saves the name to the sign-in too', async () => {
    expect(
      (
        await call('/me', {
          method: 'PUT',
          user: 'owner',
          json: { name: '顔の名前', bio: 'よろしく' },
        })
      ).status,
    ).toBe(200)
    expect(
      sqlite.db
        .prepare(
          `SELECT p.name, p.bio, u.name AS user_name FROM persona p
          JOIN user u ON u.id = p.user_id WHERE p.id = 'owner'`,
        )
        .get(),
    ).toEqual({ name: '顔の名前', bio: 'よろしく', user_name: '顔の名前' })
    // Deleting the user deletes their personas.
    sqlite.db.prepare(`DELETE FROM user WHERE id = 'friend'`).run()
    expect(sqlite.db.prepare(`SELECT id FROM persona`).all()).toEqual([
      { id: 'owner' },
    ])
  })

  it('edits an added persona as itself, apart from the sign-in', async () => {
    const work = '4f1c2a3b-5d6e-4f70-8a9b-0c1d2e3f4a5b'
    sqlite.db
      .prepare(
        `INSERT INTO persona (id, user_id, handle, name, created_at, updated_at)
        VALUES (?, 'owner', 'work_1', '仕事用', 0, 0)`,
      )
      .run(work)
    expect(
      await (await call('/me', { user: 'owner', persona: work })).json(),
    ).toEqual({ id: work, name: '仕事用', bio: '', iconUrl: null })
    expect(
      (
        await call('/me', {
          method: 'PUT',
          user: 'owner',
          persona: work,
          json: { name: '仕事の顔', bio: '本の話' },
        })
      ).status,
    ).toBe(200)
    expect(
      sqlite.db
        .prepare(
          `SELECT p.id, p.name, p.bio, u.name AS user_name FROM persona p
          JOIN user u ON u.id = p.user_id WHERE u.id = 'owner'
          ORDER BY p.id = 'owner'`,
        )
        .all(),
    ).toEqual([
      { id: work, name: '仕事の顔', bio: '本の話', user_name: 'Owner' },
      { id: 'owner', name: 'Owner', bio: '', user_name: 'Owner' },
    ])
    // Its icon is its own, kept under its ID, and goes when it is deleted.
    const saved = await call('/me/icon', {
      method: 'PUT',
      user: 'owner',
      persona: work,
      body: png,
    })
    expect(saved.status).toBe(200)
    expect((await saved.json<{ iconUrl: string }>()).iconUrl).toContain(
      `/profiles/${work}/icon?v=1`,
    )
    expect([...objects.keys()]).toEqual([
      expect.stringMatching(new RegExp(`^icons/${work}/`)),
    ])
    expect(
      await (await call('/me', { user: 'owner' })).json<object>(),
    ).toMatchObject({ id: 'owner', iconUrl: null })

    // Another user cannot act as it.
    for (const method of ['GET', 'PUT'])
      expect(
        (
          await call('/me', {
            method,
            user: 'friend',
            persona: work,
            json: method === 'PUT' ? { name: 'x', bio: '' } : undefined,
          })
        ).status,
      ).toBe(403)

    const deleted = await app.request(
      `/api/v1/personas/${work}`,
      {
        method: 'DELETE',
        headers: {
          'X-Test-User': 'owner',
          'X-Expected-User': 'owner',
          Origin: web,
        },
      },
      env,
    )
    expect(deleted.status).toBe(200)
    expect(objects.size).toBe(0)
  })

  it('does not change an icon whose persona another user took meanwhile', async () => {
    const work = '4f1c2a3b-5d6e-4f70-8a9b-0c1d2e3f4a5b'
    sqlite.db
      .prepare(
        `INSERT INTO persona (id, user_id, handle, name, created_at, updated_at)
        VALUES (?, 'owner', 'work_1', '仕事用', 0, 0)`,
      )
      .run(work)
    // Between the check and the change, the persona is deleted and made
    // again with the same ID by another user.
    const put = env.MEDIA as {
      put: (k: string, v: Uint8Array) => Promise<void>
    }
    const original = put.put
    put.put = async (key, value) => {
      await original(key, value)
      sqlite.db.prepare(`DELETE FROM persona WHERE id = ?`).run(work)
      sqlite.db
        .prepare(
          `INSERT INTO persona (id, user_id, handle, name, created_at, updated_at)
          VALUES (?, 'friend', 'taken_1', '他人', 0, 0)`,
        )
        .run(work)
    }
    const response = await call('/me/icon', {
      method: 'PUT',
      user: 'owner',
      persona: work,
      body: png,
    })
    expect(response.status).toBe(500)
    expect(
      sqlite.db.prepare(`SELECT icon_key FROM persona WHERE id = ?`).get(work),
    ).toEqual({ icon_key: null })
    expect(objects.size).toBe(0)
  })
})
