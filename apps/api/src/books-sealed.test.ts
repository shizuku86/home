import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { storeMoved } from './testing/moved'
import { sqliteD1 } from './testing/sqlite-d1'

// Once a user's library moved to encrypted storage (docs/e2ee-design.md
// stage 4), the plaintext books API refuses them; the catalog lookup stays.

const { lookupBook } = vi.hoisted(() => ({ lookupBook: vi.fn() }))
vi.mock('./book-lookup', () => ({ lookupBook }))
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

let env: Record<string, unknown>
let sqlite: ReturnType<typeof sqliteD1>

beforeEach(() => {
  sqlite = sqliteD1()
  for (const id of ['owner', 'other'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  env = { DB: sqlite.d1, AUTH_ALLOWED_EMAIL: 'owner@example.invalid' }
})

const call = (
  path: string,
  user = 'owner',
  method = 'GET',
  body?: unknown,
  expectedUser: string | null = user,
) =>
  app.request(
    `/api/v1/books${path}`,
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

const AUDIENCE = '00000000-0000-4000-8000-0000000000aa'
const state = async (user = 'owner') =>
  (await call('/sealed', user)).json<{
    sealed: boolean
    audienceId: string | null
    revision: number
  }>()
// The books written to encrypted storage first, as the move does.
const seal = (revision: number, user = 'owner', expectedUser = user) => (
  storeMoved(sqlite.db, user, AUDIENCE, [{ table: 'book', kind: 1 }]),
  call(
    '/sealed',
    user,
    'POST',
    { expectedRevision: revision, audienceId: AUDIENCE },
    expectedUser,
  )
)
const addBook = (isbn: string) =>
  call('', 'owner', 'POST', { isbn, title: '本' })

describe('a library moved to encrypted storage', () => {
  it('closes the plaintext books, for that user only', async () => {
    expect((await call('')).status).toBe(200)
    const before = await state()
    expect(before).toEqual({ sealed: false, audienceId: null, revision: 0 })
    expect((await seal(before.revision)).status).toBe(204)
    // Recording it again changes nothing.
    expect((await seal(before.revision)).status).toBe(204)
    expect(await state()).toMatchObject({ sealed: true, audienceId: AUDIENCE })
    for (const [path, method] of [
      ['', 'GET'],
      ['/tags', 'GET'],
      ['/lookup?isbn=9784004319849', 'GET'],
      ['/some-id', 'DELETE'],
    ] as const)
      expect((await call(path, 'owner', method)).status).toBe(410)
    expect((await call('', 'other')).status).toBe(200)
  })

  it('refuses to record a move that missed a change made meanwhile', async () => {
    expect((await addBook('9784088820453')).status).toBe(201)
    const read = await state()
    expect(read.revision).toBeGreaterThan(0)
    // Another tab adds a book after the move read the library.
    expect((await addBook('9784004319849')).status).toBe(201)
    expect((await seal(read.revision)).status).toBe(409)
    expect((await call('')).status).toBe(200)
    const again = await state()
    expect((await seal(again.revision)).status).toBe(204)
  })

  it('records the move only for the user it was prepared for', async () => {
    expect((await seal(0, 'other', 'owner')).status).toBe(409)
    expect((await seal(0, 'other', '')).status).toBe(400)
    expect(await state('other')).toMatchObject({ sealed: false })
  })

  it('keeps the score of a 積読 book for the move', async () => {
    const created = await (
      await call('', 'owner', 'POST', {
        isbn: '9784088820453',
        title: '本',
        readingStatus: 'finished',
        rating: 4.5,
      })
    ).json<{ id: string }>()
    await call(`/${created.id}`, 'owner', 'PATCH', { readingStatus: 'unread' })
    const [book] = await (
      await call('')
    ).json<{ rating: number | null; keptRating: number | null }[]>()
    expect(book).toMatchObject({ rating: null, keptRating: 4.5 })
  })

  it('still answers catalog lookups, with nothing of the library', async () => {
    await seal(0)
    lookupBook.mockResolvedValue({ isbn13: '9784004319849', title: '本' })
    const response = await call('/catalog?isbn=9784004319849')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      isbn13: '9784004319849',
      title: '本',
    })
    expect((await call('/catalog?isbn=1')).status).toBe(400)
  })
})

describe('the plaintext library of a user whose books moved', () => {
  const tables = [
    'book',
    'book_author',
    'book_copy',
    'book_tag',
    'book_tag_assignment',
    'book_series',
    'library_location',
  ]
  const rows = (user: string) =>
    Object.fromEntries(
      tables.map((table) => [
        table,
        (
          sqlite.db
            .prepare(
              table === 'book_author' ||
                table === 'book_copy' ||
                table === 'book_tag_assignment'
                ? `SELECT COUNT(*) AS n FROM ${table}
                   WHERE book_id IN (SELECT id FROM book WHERE user_id = ?)`
                : `SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`,
            )
            .get(user) as { n: number }
        ).n,
      ]),
    )
  const fill = async (user: string) => {
    sqlite.db
      .prepare(
        `INSERT INTO library_location (id, user_id, name, created_at, updated_at)
         VALUES (?, ?, '本棚', 0, 0)`,
      )
      .run(`shelf-${user}`, user)
    const response = await call('', user, 'POST', {
      isbn: '9784088820453',
      title: '本',
      seriesName: 'シリーズ',
      tags: ['漫画'],
      authors: [{ name: '著者' }],
      copies: [{ locationId: `shelf-${user}` }],
    })
    expect(response.status).toBe(201)
  }
  const none = Object.fromEntries(tables.map((table) => [table, 0]))

  it('is deleted when the move is recorded, and only then', async () => {
    await fill('owner')
    await fill('other')
    // A move that missed a change is refused, and deletes nothing.
    expect((await seal(0)).status).toBe(409)
    expect(rows('owner')).not.toEqual(none)
    expect((await seal((await state()).revision)).status).toBe(204)
    expect(rows('owner')).toEqual(none)
    // Another user's library stays.
    expect(Object.values(rows('other')).every((n) => n > 0)).toBe(true)
  })

  it('is deleted by the migration for moves recorded before', async () => {
    await fill('owner')
    await fill('other')
    sqlite.db
      .prepare(
        `INSERT INTO library_sealed (user_id, audience_id, sealed_at)
         VALUES ('owner', ?, 0)`,
      )
      .run(AUDIENCE)
    sqlite.db.exec(
      readFileSync(
        join(
          import.meta.dirname,
          '..',
          'migrations',
          '0040_purge_moved_plaintext.sql',
        ),
        'utf8',
      ),
    )
    expect(rows('owner')).toEqual(none)
    expect(Object.values(rows('other')).every((n) => n > 0)).toBe(true)
  })
})

describe('a move the server cannot see is complete', () => {
  it('deletes nothing unless every book is in an audience of the user', async () => {
    await addBook('9784088820453')
    await addBook('9784004319849')
    // Read afresh each time: a refused request still raises the revision.
    const post = async () =>
      call('/sealed', 'owner', 'POST', {
        expectedRevision: (await state()).revision,
        audienceId: AUDIENCE,
      })
    const books = () =>
      (
        sqlite.db
          .prepare(`SELECT COUNT(*) AS n FROM book WHERE user_id = 'owner'`)
          .get() as { n: number }
      ).n
    // No such audience.
    expect((await post()).status).toBe(409)
    // Another user's audience, though the books are written there.
    storeMoved(sqlite.db, 'other', AUDIENCE, [])
    storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'book', kind: 1 }])
    expect((await post()).status).toBe(409)
    sqlite.db.prepare('DELETE FROM sealed_item').run()
    sqlite.db.prepare('DELETE FROM audience').run()
    // The user's own audience, with one book not written there.
    storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'book', kind: 1 }])
    sqlite.db
      .prepare(
        `DELETE FROM sealed_item WHERE id = (SELECT id FROM book LIMIT 1)`,
      )
      .run()
    expect((await post()).status).toBe(409)
    // An item of another kind under the same ID does not count either.
    storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'book', kind: 2 }])
    expect((await post()).status).toBe(409)
    expect(books()).toBe(2)
    expect((await state()).sealed).toBe(false)
    // Every book written there: recorded, and the plaintext goes.
    storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'book', kind: 1 }])
    expect((await post()).status).toBe(204)
    expect(books()).toBe(0)
  })
})
