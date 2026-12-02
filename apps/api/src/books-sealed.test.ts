import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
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

beforeEach(() => {
  const sqlite = sqliteD1()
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
const seal = (revision: number, user = 'owner', expectedUser = user) =>
  call(
    '/sealed',
    user,
    'POST',
    { expectedRevision: revision, audienceId: AUDIENCE },
    expectedUser,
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
