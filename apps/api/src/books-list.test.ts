import { beforeEach, describe, expect, it, vi } from 'vitest'

import { booksApp } from './books'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

const row = (id: string, title: string) => ({
  id,
  title,
  isbn13: null,
  price_code: null,
  c_code: null,
  list_price_ex_tax: null,
  series_id: null,
  series_name: null,
  volume_number: null,
  language: 'ja',
  edition: null,
  subtitle: null,
  publisher: null,
  published_date: null,
  description: null,
  cover_image_url: null,
  metadata_source: 'manual',
  metadata_source_id: null,
  amazon_url: null,
  amazon_product_url: null,
  reading_status: 'unread',
  genre: null,
  created_at: 0,
  updated_at: 0,
})

/** Answers each statement by the table it reads and records its bindings. */
function database(books: ReturnType<typeof row>[]) {
  const calls: { sql: string; binds: unknown[] }[] = []
  const results = (sql: string) => {
    if (sql.includes('SELECT b.*')) return books
    if (sql.includes('FROM book_author')) {
      return [
        { book_id: 'b', name: '作画', role: '漫画' },
        { book_id: 'a', name: '著者A', role: '著者' },
        { book_id: 'b', name: '原作', role: '原作' },
      ]
    }
    if (sql.includes('FROM book_copy')) {
      return [
        {
          book_id: 'a',
          id: 'c1',
          format: 'paper',
          quantity: 2,
          status: 'owned',
          acquisition_condition: 'new',
          purchase_price: null,
          location_id: 'l1',
          location_name: '本棚',
          acquired_date: null,
          notes: null,
        },
      ]
    }
    if (sql.includes('FROM book_tag')) return [{ book_id: 'b', name: '名作' }]
    return books
  }
  return {
    calls,
    prepare: (sql: string) => {
      const call = { sql, binds: [] as unknown[] }
      calls.push(call)
      const statement = {
        bind: (...binds: unknown[]) => {
          call.binds = binds
          return statement
        },
        all: async () => ({ results: results(sql) }),
        // The library revision: none yet.
        first: async () => null,
      }
      return statement
    },
  }
}

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('book list', () => {
  it('returns every book with a fixed number of owner-scoped queries', async () => {
    const books = Array.from({ length: 120 }, (_, index) =>
      row(index === 0 ? 'a' : index === 1 ? 'b' : `x${index}`, `本${index}`),
    )
    const db = database(books)
    const response = await booksApp.request('/', {}, { DB: db })
    expect(response.status).toBe(200)
    const body: { id: string }[] = await response.json()
    expect(body).toHaveLength(120)
    expect(body[0]).toMatchObject({
      id: 'a',
      authors: [{ name: '著者A' }],
      locationName: '本棚',
      tags: [],
    })
    expect(body[1]).toMatchObject({
      id: 'b',
      authors: [{ name: '作画' }, { name: '原作' }],
      copies: [],
      tags: ['名作'],
    })
    // Whether the library moved, the revision (for the ETag), one query
    // for the books, and one per related table, never per book.
    expect(db.calls).toHaveLength(6)
    expect(db.calls[0].sql).toContain('FROM library_sealed')
    expect(db.calls[1].sql).toContain('FROM library_revision')
    for (const call of db.calls) expect(call.binds[0]).toBe('owner')
    // No limit unless one is asked for (-1 is SQLite's "no limit").
    expect(db.calls[2].binds.at(-1)).toBe(-1)
  })

  it('skips the related queries for an empty library', async () => {
    const db = database([])
    const response = await booksApp.request('/', {}, { DB: db })
    expect(await response.json()).toEqual([])
    expect(db.calls).toHaveLength(3)
  })

  it('rejects anonymous requests', async () => {
    session.mockResolvedValue(null)
    const response = await booksApp.request('/', {}, { DB: database([]) })
    expect(response.status).toBe(401)
  })
})
