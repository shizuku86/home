import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import { normalizeIsbn } from './catalog'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// What the catalogs say about an ISBN (catalog.ts), with nothing of the
// user's library.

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
  lookupBook.mockReset()
  env = { DB: sqliteD1().d1 }
})

const call = (path: string, user: string | null = 'owner') =>
  app.request(
    `/api/v1/books${path}`,
    { headers: user ? { 'X-Test-User': user } : {} },
    env,
  )

describe('the catalog lookup', () => {
  it('answers what the catalogs say, to a signed-in user', async () => {
    lookupBook.mockResolvedValue({ isbn13: '9784004319849', title: '本' })
    const response = await call('/catalog?isbn=978-4-00-431984-9')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      isbn13: '9784004319849',
      title: '本',
    })
    expect(lookupBook.mock.calls[0][0]).toBe('9784004319849')
  })

  it('refuses a bad ISBN, nobody, and says when nothing is known', async () => {
    expect((await call('/catalog?isbn=1')).status).toBe(400)
    expect((await call('/catalog?isbn=9784004319849', null)).status).toBe(401)
    // The query is checked first, as before anyone is asked for.
    expect((await call('/catalog', null)).status).toBe(400)
    // A path that is not a route is not found, signed in or not.
    expect((await call('/nothing', null)).status).toBe(404)
    lookupBook.mockResolvedValue(null)
    expect((await call('/catalog?isbn=9784004319849')).status).toBe(404)
  })
})

describe('ISBN normalization', () => {
  it('takes hyphens and spaces, and checks the check digit', () => {
    expect(normalizeIsbn('978-4-10-101001-4')).toBe('9784101010014')
    expect(normalizeIsbn('9784101010015')).toBeNull()
    expect(normalizeIsbn('410101001X')).toBeNull()
    expect(normalizeIsbn(undefined)).toBeNull()
  })
})
