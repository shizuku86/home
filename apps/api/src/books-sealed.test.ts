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

const call = (path: string, user = 'owner', method = 'GET') =>
  app.request(
    `/api/v1/books${path}`,
    { method, headers: { 'X-Test-User': user } },
    env,
  )

describe('a library moved to encrypted storage', () => {
  it('closes the plaintext books, for that user only', async () => {
    expect((await call('')).status).toBe(200)
    expect(await (await call('/sealed')).json()).toEqual({ sealed: false })
    expect((await call('/sealed', 'owner', 'POST')).status).toBe(204)
    // Recording it again changes nothing.
    expect((await call('/sealed', 'owner', 'POST')).status).toBe(204)
    expect(await (await call('/sealed')).json()).toEqual({ sealed: true })
    for (const [path, method] of [
      ['', 'GET'],
      ['/tags', 'GET'],
      ['/lookup?isbn=9784004319849', 'GET'],
      ['/some-id', 'DELETE'],
    ] as const)
      expect((await call(path, 'owner', method)).status).toBe(410)
    expect((await call('', 'other')).status).toBe(200)
  })

  it('still answers catalog lookups, with nothing of the library', async () => {
    await call('/sealed', 'owner', 'POST')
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
