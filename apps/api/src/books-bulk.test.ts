import { beforeEach, describe, expect, it, vi } from 'vitest'

import { booksApp } from './books'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

/** A fake D1 that records statements; names are never found, so they are created. */
function database() {
  const batched: { sql: string; values: unknown[] }[] = []
  const ran: { sql: string; values: unknown[] }[] = []
  const statement = (sql: string) => {
    const self = {
      sql,
      values: [] as unknown[],
      bind: (...values: unknown[]) => {
        self.values = values
        return self
      },
      first: async () => null,
      all: async () => ({ results: [] }),
      run: async () => {
        ran.push({ sql, values: self.values })
        return { meta: { changes: 1 } }
      },
    }
    return self
  }
  return {
    batched,
    ran,
    prepare: (sql: string) => statement(sql),
    batch: async (statements: { sql: string; values: unknown[] }[]) => {
      // The library revision rides along with every change; leave it out.
      batched.push(
        ...statements.filter(
          (item) => !item.sql.includes('INSERT INTO library_revision'),
        ),
      )
      for (const item of statements)
        if (/^\s*INSERT INTO library_location/.test(item.sql)) ran.push(item)
      return statements.map(() => ({ meta: { changes: 2 } }))
    },
  }
}

const bulk = (db: ReturnType<typeof database>, body: unknown) =>
  booksApp.request(
    '/bulk',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    { DB: db },
  )

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('POST /bulk', () => {
  it("updates only the user's chosen books, in one statement", async () => {
    const db = database()
    const response = await bulk(db, {
      ids: ['a', 'b', 'a'],
      changes: { publisher: 'ＫＡＤＯＫＡＷＡ', label: ' 角川文庫 ' },
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ updated: 2 })
    expect(db.batched).toHaveLength(1)
    const [update] = db.batched
    expect(update.sql).toMatch(/publisher = \?, label = \?/)
    expect(update.sql).toMatch(/WHERE user_id = \? AND id IN/)
    expect(update.values.slice(1)).toEqual([
      'KADOKAWA',
      '角川文庫',
      'owner',
      '["a","b"]',
    ])
  })

  it("sets the price of every copy of the user's books", async () => {
    const db = database()
    await bulk(db, { ids: ['a', 'b'], changes: { purchasePrice: 'unknown' } })
    const update = db.batched.find((item) =>
      item.sql.includes('UPDATE book_copy SET purchase_price'),
    )
    expect(update?.sql).toMatch(
      /WHERE book_id IN \(SELECT id FROM book WHERE user_id = \?/,
    )
    expect(update?.values).toEqual([
      null,
      'unknown',
      expect.any(Number),
      'owner',
      '["a","b"]',
    ])
  })

  it("approves each book's own current cover", async () => {
    const db = database()
    await bulk(db, { ids: ['a'], changes: { coverApproved: true } })
    expect(db.batched[0].sql).toMatch(/cover_approved_url = cover_image_url/)
    const undo = database()
    await bulk(undo, { ids: ['a'], changes: { coverApproved: false } })
    expect(undo.batched[0].sql).toMatch(/cover_approved_url = NULL/)
  })

  it('records a temporary place with its time, and clears it', async () => {
    const db = database()
    await bulk(db, { ids: ['a'], changes: { temporaryLocation: '鞄の中' } })
    const [, place, at] = db.batched[0].values
    expect(place).toBe('鞄の中')
    expect(typeof at).toBe('number')

    const cleared = database()
    await bulk(cleared, { ids: ['a'], changes: { temporaryLocation: null } })
    expect(cleared.batched[0].values.slice(1, 3)).toEqual([null, null])
  })

  it('moves every copy to the place, creating it once', async () => {
    const db = database()
    await bulk(db, { ids: ['a', 'b'], changes: { locationName: '寝室の棚' } })
    expect(
      db.ran.filter((item) =>
        item.sql.includes('INSERT INTO library_location'),
      ),
    ).toHaveLength(1)
    const copies = db.batched.find((item) =>
      item.sql.includes('UPDATE book_copy SET location_id'),
    )
    expect(copies?.sql).toMatch(/SELECT id FROM book WHERE user_id = \?/)
    expect(copies?.values.slice(2)).toEqual(['owner', '["a","b"]'])
  })

  it('adds tags without removing others', async () => {
    const db = database()
    await bulk(db, { ids: ['a'], changes: { addTags: ['お気に入り'] } })
    const sql = db.batched.map((item) => item.sql).join(' ')
    expect(sql).toMatch(/INSERT OR IGNORE INTO book_tag_assignment/)
    expect(sql).not.toMatch(/DELETE FROM book_tag_assignment/)
  })

  it('rejects an empty change and needs a session', async () => {
    expect((await bulk(database(), { ids: ['a'], changes: {} })).status).toBe(
      400,
    )
    session.mockResolvedValue(null)
    expect(
      (await bulk(database(), { ids: ['a'], changes: { label: null } })).status,
    ).toBe(401)
  })
})
