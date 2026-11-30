import { beforeEach, describe, expect, it, vi } from 'vitest'

import { booksApp } from './books'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

interface Call {
  sql: string
  binds: unknown[]
}

interface Existing {
  reading_status: string
  genres: string
  series_id: string | null
  rating_tenths: number | null
}

/**
 * A fake D1 that answers by SQL text. `seriesRating` is the score in tenths
 * the series' read volumes share; `ownSeries` says whether the series is the
 * user's; `existing` is the stored book a PATCH or GET starts from.
 */
const unreadVolume: Existing = {
  reading_status: 'unread',
  genres: '["manga"]',
  series_id: 's1',
  rating_tenths: null,
}

function database({
  seriesRating = null as number | null,
  ownSeries = true,
  existing = unreadVolume,
}: {
  seriesRating?: number | null
  ownSeries?: boolean
  existing?: Existing
} = {}) {
  const calls: Call[] = []
  const batches: Call[][] = []
  const statement = (sql: string) => {
    const call: Call = { sql, binds: [] }
    const self = {
      call,
      bind: (...binds: unknown[]) => {
        call.binds = binds
        return self
      },
      first: async () => {
        if (sql.includes('SELECT rating_tenths FROM book'))
          return seriesRating == null ? null : { rating_tenths: seriesRating }
        if (sql.includes('SELECT reading_status, genres, series_id'))
          return existing
        if (sql.includes('FROM book_series WHERE id = ? AND user_id = ?'))
          return ownSeries ? { id: 's1' } : null
        if (sql.includes('FROM book_series WHERE user_id = ? AND name = ?'))
          return { id: 's1' }
        if (sql.includes('WHERE b.id = ? AND b.user_id = ?'))
          return {
            id: 'new',
            title: 'NARUTO 巻ノ73',
            language: 'ja',
            metadata_source: 'manual',
            reading_status: existing.reading_status,
            genres: '["manga"]',
            rating_tenths: existing.rating_tenths,
            created_at: 0,
            updated_at: 0,
          }
        return null
      },
      all: async () => ({ results: [] }),
      run: async () => ({ meta: { changes: 3 } }),
    }
    return self
  }
  return {
    calls,
    batches,
    prepare: (sql: string) => {
      const created = statement(sql)
      calls.push(created.call)
      return created
    },
    batch: async (statements: ReturnType<typeof statement>[]) => {
      batches.push(statements.map((value) => value.call))
      return statements.map(() => ({ meta: { changes: 3 } }))
    },
  }
}

const create = (db: ReturnType<typeof database>, body: object) =>
  booksApp.request(
    '/',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        isbn: '9784088728407',
        title: 'NARUTO 巻ノ73',
        seriesName: 'NARUTO',
        ...body,
      }),
    },
    { DB: db },
  )

const patch = (db: ReturnType<typeof database>, body: object) =>
  booksApp.request(
    '/new',
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    { DB: db },
  )

/** The rating bound into the INSERT, found by its column position. */
function insertedRating(db: ReturnType<typeof database>) {
  const insert = db.batches[0].find((call) =>
    call.sql.includes('INSERT INTO book\n'),
  )
  if (!insert) throw new Error('no book insert')
  const columns = insert.sql
    .slice(insert.sql.indexOf('(') + 1, insert.sql.indexOf(')'))
    .split(',')
    .map((column) => column.trim())
  return insert.binds[columns.indexOf('rating_tenths')]
}

/** The PATCH's book update. */
function bookUpdate(db: ReturnType<typeof database>) {
  const update = db.batches
    .flat()
    .find((call) => call.sql.startsWith('UPDATE book SET'))
  if (!update) throw new Error('no book update')
  return update
}

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('ratings on registration', () => {
  it('gives a read manga volume the rating its series shares', async () => {
    const db = database({ seriesRating: 42 })
    const response = await create(db, {
      genres: ['manga'],
      readingStatus: 'finished',
    })
    expect(response.status).toBe(201)
    expect(insertedRating(db)).toBe(42)
  })

  it('leaves 積読 volumes and other books unrated', async () => {
    const unread = database({ seriesRating: 42 })
    await create(unread, { genres: ['manga'] })
    expect(insertedRating(unread)).toBeNull()

    const shinsho = database({ seriesRating: 42 })
    await create(shinsho, { genres: ['nonfiction'], readingStatus: 'finished' })
    expect(insertedRating(shinsho)).toBeNull()
  })

  it('stores a decimal rating in tenths', async () => {
    const db = database({ seriesRating: 42 })
    await create(db, {
      genres: ['manga'],
      readingStatus: 'abandoned',
      rating: 2.3,
    })
    expect(insertedRating(db)).toBe(23)
  })

  it('rejects ratings outside 1.0–5.0 or finer than 0.1', async () => {
    for (const rating of [0.9, 5.1, 3.25]) {
      const response = await create(database(), {
        readingStatus: 'finished',
        rating,
      })
      expect(response.status).toBe(400)
    }
  })

  it('rejects a rating on a 積読 book', async () => {
    const response = await create(database(), { rating: 4 })
    expect(response.status).toBe(400)
  })
})

describe('rating one book', () => {
  it('saves a decimal rating on a book being read', async () => {
    const db = database({
      existing: {
        reading_status: 'reading',
        genres: '["manga"]',
        series_id: 's1',
        rating_tenths: null,
      },
    })
    const response = await patch(db, { rating: 3.7 })
    expect(response.status).toBe(200)
    const update = bookUpdate(db)
    expect(update.sql).toContain('rating_tenths = ?')
    expect(update.binds).toContain(37)
  })

  it('rejects a rating while the book stays 積読', async () => {
    const db = database()
    expect((await patch(db, { rating: 4 })).status).toBe(400)
    expect(db.batches).toHaveLength(0)
  })

  it('accepts a rating together with a move out of 積読', async () => {
    const db = database()
    const response = await patch(db, { readingStatus: 'finished', rating: 4 })
    expect(response.status).toBe(200)
    expect(bookUpdate(db).binds).toContain(40)
  })

  it('gives a manga volume the series rating once it is read', async () => {
    const db = database({ seriesRating: 45 })
    await patch(db, { readingStatus: 'finished' })
    const update = bookUpdate(db)
    expect(update.sql).toContain('rating_tenths = ?')
    expect(update.binds).toContain(45)
  })

  it('hides the stored score of a 積読 book', async () => {
    const db = database({
      existing: {
        reading_status: 'unread',
        genres: '["manga"]',
        series_id: 's1',
        rating_tenths: 40,
      },
    })
    const response = await booksApp.request('/new', {}, { DB: db })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ rating: null })
  })

  it('shows the stored score of a 挫折 book as a decimal', async () => {
    const db = database({
      existing: {
        reading_status: 'abandoned',
        genres: '["manga"]',
        series_id: 's1',
        rating_tenths: 25,
      },
    })
    const response = await booksApp.request('/new', {}, { DB: db })
    expect(await response.json()).toMatchObject({ rating: 2.5 })
  })
})

describe('rating a whole series', () => {
  const rate = (db: ReturnType<typeof database>, rating: number | null) =>
    booksApp.request(
      '/series/s1/rating',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rating }),
      },
      { DB: db },
    )

  it('rates the read books of the series and clears 積読 ones', async () => {
    const db = database()
    const response = await rate(db, 4.5)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ updated: 3 })
    const [rated, cleared] = db.batches[0]
    expect(rated.binds).toEqual([45, expect.any(Number), 'owner', 's1'])
    expect(rated.sql).toContain("reading_status != 'unread'")
    expect(cleared.sql).toContain('rating_tenths = NULL')
    expect(cleared.sql).toContain("reading_status = 'unread'")
    expect(cleared.binds).toEqual(['owner', 's1'])
  })

  it('can clear the rating', async () => {
    const db = database()
    await rate(db, null)
    expect(db.batches[0][0].binds[0]).toBeNull()
  })

  it('does not touch another user’s series', async () => {
    const db = database({ ownSeries: false })
    expect((await rate(db, 5)).status).toBe(404)
    expect(db.batches).toHaveLength(0)
  })

  it('rejects anonymous requests', async () => {
    session.mockResolvedValue(null)
    expect((await rate(database(), 5)).status).toBe(401)
  })
})
