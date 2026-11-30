import { beforeEach, describe, expect, it, vi } from 'vitest'

import { booksApp } from './books'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

/** A fake D1 that records SQL and answers the few reads the route makes. */
function database({ owned = true } = {}) {
  const run: string[] = []
  const batched: string[] = []
  const statement = (sql: string) => {
    const self = {
      sql,
      bind: () => self,
      first: async () => {
        if (sql.startsWith('SELECT id FROM book WHERE'))
          return owned ? { id: 'b1' } : null
        if (sql.includes('FROM book_tag WHERE user_id = ? AND name = ?'))
          return { id: 'tag-existing' }
        // loadBook: the book row itself.
        if (sql.includes('FROM book b'))
          return {
            id: 'b1',
            title: '本',
            language: 'ja',
            reading_status: 'finished',
            genres: '[]',
            metadata_source: 'manual',
            created_at: 0,
            updated_at: 0,
          }
        return null
      },
      all: async () => ({ results: [] }),
      run: async () => {
        run.push(sql)
        return { meta: { changes: 1 } }
      },
    }
    return self
  }
  return {
    run,
    batched,
    prepare: (sql: string) => statement(sql),
    batch: async (statements: { sql: string }[]) => {
      batched.push(...statements.map((item) => item.sql))
      return statements.map(() => ({ meta: { changes: 1 } }))
    },
  }
}

const add = (db: ReturnType<typeof database>, tags: unknown) =>
  booksApp.request(
    '/b1/tags',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags }),
    },
    { DB: db },
  )

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('POST /{id}/tags', () => {
  it('adds tags without deleting the ones the book has', async () => {
    const db = database()
    const response = await add(db, ['再読したい'])
    expect(response.status).toBe(200)
    expect(db.batched.some((sql) => sql.includes('INSERT OR IGNORE'))).toBe(
      true,
    )
    expect([...db.batched, ...db.run].join('\n')).not.toMatch(
      /DELETE FROM book_tag_assignment/,
    )
  })

  it("refuses another user's book", async () => {
    const db = database({ owned: false })
    expect((await add(db, ['再読したい'])).status).toBe(404)
    expect(db.batched).toEqual([])
  })

  it('needs at least one tag', async () => {
    expect((await add(database(), [])).status).toBe(400)
  })
})
