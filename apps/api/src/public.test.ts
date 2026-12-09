import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { shelfOf } from './public/shelf-of'
import { sqliteD1 } from './testing/sqlite-d1'

// Public accounts (docs/accounts-design.md 4, A3) against a real SQLite
// database with every migration; the session is read from a test header.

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
const work = '11111111-1111-4111-8111-111111111111'
let sqlite: ReturnType<typeof sqliteD1>
let objects: Map<string, Uint8Array>
let env: Record<string, unknown>

beforeEach(() => {
  sqlite = sqliteD1()
  objects = new Map()
  env = {
    DB: sqlite.d1,
    WEB_ORIGIN: web,
    API_ORIGIN: 'https://api.test',
    MEDIA: {
      get: async (key: string) => {
        const value = objects.get(key)
        return value ? { body: value } : null
      },
    },
  }
  for (const id of ['owner', 'friend'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  sqlite.db
    .prepare(
      `UPDATE persona SET handle = 'owner_1', bio = 'こんにちは' WHERE id = 'owner'`,
    )
    .run()
  sqlite.db
    .prepare(
      `INSERT INTO persona (id, user_id, handle, name, created_at, updated_at)
      VALUES (?, 'owner', 'work_1', '仕事用', 0, 0)`,
    )
    .run(work)
  // The owner's library, its index at version 5.
  sqlite.db
    .prepare(
      `INSERT INTO audience (id, owner_id, version, write_epoch,
      readable_epochs, statement, signature, created_at, updated_at)
      VALUES ('library', 'owner', 1, 1, '1', 's', 's', 0, 0)`,
    )
    .run()
  sqlite.db
    .prepare(
      `INSERT INTO owner_index VALUES ('library', 1, 5, 'n', 'b', 's', 0)`,
    )
    .run()
})

const readAt = { audienceId: 'library', epoch: '1', version: '5' }

function call(
  path: string,
  options: {
    method?: string
    user?: string
    persona?: string
    json?: unknown
    origin?: string
  } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {}
  if (options.user) headers['X-Test-User'] = options.user
  if (options.user && method !== 'GET') {
    headers['X-Expected-User'] = options.user
    headers.Origin = options.origin ?? web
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

const book = {
  title: '本',
  subtitle: null,
  authors: ['著者'],
  seriesName: null,
  volumeNumber: null,
  publisher: '出版社',
  coverImageUrl: 'https://example.test/cover.jpg',
  tags: [],
  readingStatus: 'read',
  rating: 4,
  isbn13: '9784000000000',
  label: null,
  labelNumber: null,
  genres: ['novel'],
  language: 'ja',
  publishedDate: '2020-01-01',
  addedOn: '2026-12-06',
  magazine: null,
}

const setPublic = (id: string, shown: boolean, user = 'owner') =>
  call(`/personas/${id}/visibility`, {
    method: 'PUT',
    user,
    json: { public: shown },
  })

const putShelf = (
  books: unknown[],
  persona?: string,
  user = 'owner',
  at: unknown = readAt,
) =>
  call('/public/me/shelf', {
    method: 'PUT',
    user,
    persona,
    json: { shelf: 1, books, readAt: at },
  })

describe('public accounts', () => {
  it('serves nothing of a persona until it is made public', async () => {
    expect((await call('/public/owner_1')).status).toBe(404)
    // A copy is not kept for a persona that is not public.
    expect((await putShelf([book])).status).toBe(409)
    expect(sqlite.db.prepare(`SELECT * FROM public_shelf`).all()).toEqual([])
    const list = await (
      await call('/personas', { user: 'owner' })
    ).json<{ personas: { id: string; public: boolean }[] }>()
    expect(list.personas.map((p) => p.public)).toEqual([false, false])
  })

  it('serves a public persona’s profile and shelf to anyone, and nothing once private', async () => {
    expect((await setPublic(work, true)).status).toBe(200)
    expect((await putShelf([book], work)).status).toBe(200)
    // Unchanged: still fine, nothing written.
    expect((await putShelf([book], work)).status).toBe(200)

    const shown = await call('/public/work_1')
    expect(shown.status).toBe(200)
    expect(shown.headers.get('Cache-Control')).toBe('no-store')
    const body = await shown.json<Record<string, unknown>>()
    expect(body).toEqual({
      handle: 'work_1',
      name: '仕事用',
      bio: '',
      iconVersion: null,
      books: [book],
      view: {},
    })
    // Never the persona's ID, nor whose it is.
    expect(JSON.stringify(body)).not.toContain(work)
    expect(JSON.stringify(body)).not.toContain('owner')
    // The main persona is not public with it.
    expect((await call('/public/owner_1')).status).toBe(404)

    expect((await setPublic(work, false)).status).toBe(200)
    expect((await call('/public/work_1')).status).toBe(404)
    expect(sqlite.db.prepare(`SELECT * FROM public_shelf`).all()).toEqual([])
    expect((await putShelf([book], work)).status).toBe(409)
  })

  it('takes a shelf only from the owner, as their own persona, from the web app', async () => {
    await setPublic(work, true)
    expect((await setPublic(work, true, 'friend')).status).toBe(404)
    expect((await putShelf([book], work, 'friend')).status).toBe(403)
    expect(
      (
        await call('/public/me/shelf', {
          method: 'PUT',
          user: 'owner',
          persona: work,
          origin: 'https://evil.test',
          json: { shelf: 1, books: [book] },
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await app.request(
          '/api/v1/public/me/shelf',
          { method: 'PUT', body: '{}' },
          env,
        )
      ).status,
    ).toBe(401)
  })

  it('keeps only the known fields, checked', async () => {
    await setPublic('owner', true)
    expect(
      (await putShelf([{ ...book, note: '秘密のメモ', price: 1000 }])).status,
    ).toBe(200)
    const body = await (
      await call('/public/owner_1')
    ).json<{ bio: string; books: unknown[]; view: unknown }>()
    expect(body.bio).toBe('こんにちは')
    expect(body.books).toEqual([book])
    expect(body.view).toEqual({})
    for (const bad of [
      { ...book, title: '' },
      { ...book, coverImageUrl: 'javascript:alert(1)' },
      { ...book, coverImageUrl: 'http://example.test/x.jpg' },
      { ...book, rating: 11 },
      { ...book, authors: 'x' },
      { ...book, addedOn: 'yesterday' },
      { ...book, magazine: { code: '1234', year: 2026, issue: 1 } },
      { ...book, magazine: { code: '09971', year: 2026, issue: 100 } },
      'a book',
    ])
      expect((await putShelf([bad])).status).toBe(400)
    expect(shelfOf({ shelf: 2, books: [] })).toBeUndefined()
    // How the shelf opens: kept when valid, left out when not.
    const table = { sort: 'title', group: 'series', layout: 'table' }
    expect(
      shelfOf({
        shelf: 1,
        books: [],
        view: { books: table, magazines: { ...table, sort: 'updated' } },
      }),
    ).toEqual({ shelf: 1, books: [], view: { books: table } })
    expect(shelfOf({ shelf: 1, books: [], view: 'x' })).toEqual({
      shelf: 1,
      books: [],
    })
    // Older shelves lack the later fields.
    expect(
      shelfOf({
        shelf: 1,
        books: [
          {
            title: 't',
            subtitle: null,
            authors: [],
            seriesName: null,
            volumeNumber: null,
            publisher: null,
            coverImageUrl: null,
            tags: [],
            readingStatus: 'unread',
            rating: null,
          },
        ],
      })?.books[0],
    ).toMatchObject({
      isbn13: null,
      genres: [],
      addedOn: null,
      magazine: null,
    })
    // A magazine issue keeps its 雑誌コード and 号, nothing more.
    expect(
      shelfOf({
        shelf: 1,
        books: [
          {
            ...book,
            magazine: { code: '09971', year: 2026, issue: 1, jan: 'x' },
          },
        ],
      })?.books[0].magazine,
    ).toEqual({ code: '09971', year: 2026, issue: 1, week: null, extra: false })
  })

  it('serves the icon of a public persona only', async () => {
    objects.set('icons/owner/1', new Uint8Array([1, 2, 3]))
    sqlite.db
      .prepare(
        `UPDATE persona SET icon_key = 'icons/owner/1', icon_type = 'image/png',
        icon_version = 3 WHERE id = 'owner'`,
      )
      .run()
    expect((await call('/public/owner_1/icon')).status).toBe(404)
    await setPublic('owner', true)
    const icon = await call('/public/owner_1/icon')
    expect(icon.status).toBe(200)
    expect(icon.headers.get('Content-Type')).toBe('image/png')
    expect(icon.headers.get('Cache-Control')).toBe('no-store')
    expect(
      (await (await call('/public/owner_1')).json<{ iconVersion: number }>())
        .iconVersion,
    ).toBe(3)
  })

  it('removes the copy with the persona', async () => {
    await setPublic(work, true)
    await putShelf([book], work)
    sqlite.db.prepare(`DELETE FROM persona WHERE id = ?`).run(work)
    expect(sqlite.db.prepare(`SELECT * FROM public_shelf`).all()).toEqual([])
  })

  it('takes a copy only from books read at the library as it is now', async () => {
    await setPublic(work, true)
    // The library changed after these books were read (another tab).
    sqlite.db.prepare(`UPDATE owner_index SET version = 6`).run()
    const stale = await putShelf([book], work)
    expect(stale.status).toBe(409)
    expect(await stale.json()).toEqual({ error: 'Stale' })
    expect(sqlite.db.prepare(`SELECT * FROM public_shelf`).all()).toEqual([])
    const now = { ...readAt, version: '6' }
    expect((await putShelf([book], work, 'owner', now)).status).toBe(200)
    // Not another's library, nor an older epoch, nor a missing one.
    sqlite.db
      .prepare(
        `INSERT INTO audience (id, owner_id, version, write_epoch,
        readable_epochs, statement, signature, created_at, updated_at)
        VALUES ('theirs', 'friend', 1, 1, '1', 's', 's', 0, 0)`,
      )
      .run()
    sqlite.db
      .prepare(
        `INSERT INTO owner_index VALUES ('theirs', 1, 1, 'n', 'b', 's', 0)`,
      )
      .run()
    sqlite.db
      .prepare(
        `INSERT INTO owner_index VALUES ('library', 2, 1, 'n', 'b', 's', 0)`,
      )
      .run()
    for (const at of [{ audienceId: 'theirs', epoch: '1', version: '1' }, now])
      expect((await putShelf([], work, 'owner', at)).status).toBe(409)
    expect((await putShelf([], work, 'owner', null)).status).toBe(400)
  })

  it('counts the size in bytes', async () => {
    await setPublic('owner', true)
    // Under a million characters, over a million bytes.
    const title = 'あ'.repeat(400)
    const many = Array.from({ length: 1000 }, () => ({ ...book, title }))
    const body = JSON.stringify({ shelf: 1, books: many, readAt })
    expect(body.length).toBeLessThan(1024 * 1024)
    const response = await app.request(
      '/api/v1/public/me/shelf',
      {
        method: 'PUT',
        headers: {
          'X-Test-User': 'owner',
          'X-Expected-User': 'owner',
          Origin: web,
          'Content-Type': 'application/json',
        },
        body: new Blob([body]).stream(),
        duplex: 'half',
      } as RequestInit,
      env,
    )
    expect(response.status).toBe(413)
  })
})
