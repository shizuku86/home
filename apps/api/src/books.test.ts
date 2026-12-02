import { beforeEach, describe, expect, it, vi } from 'vitest'

import { booksApp } from './books'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

function database() {
  const statement = {
    bind: vi.fn((..._values: unknown[]) => statement),
    first: vi
      .fn()
      .mockResolvedValue({ id: 'book', created_at: 0, updated_at: 0 }),
    all: vi.fn().mockResolvedValue({ results: [] }),
    run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
  }
  return {
    prepare: vi.fn((_sql: string) => statement),
    batch: vi.fn().mockResolvedValue([]),
    statement,
  }
}

const productUrl =
  'https://www.amazon.co.jp/商品名/dp/B012345678/ref=test?tag=x'
const canonical = 'https://www.amazon.co.jp/dp/B012345678/'

describe('book product URL persistence', () => {
  it.each(['POST', 'PATCH'])(
    'normalizes before %s persistence',
    async (method) => {
      const db = database()
      if (method === 'POST') db.statement.first.mockResolvedValueOnce(null)
      const response = await booksApp.request(
        method === 'POST' ? '/' : '/book',
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(method === 'POST' ? { isbn: '9784101010014' } : {}),
            title: '本',
            amazonProductUrl: productUrl,
          }),
        },
        { DB: db },
      )
      expect(response.status).toBe(method === 'POST' ? 201 : 200)
      expect(db.batch).toHaveBeenCalledOnce()
      expect(
        db.statement.bind.mock.calls.some((values) =>
          values.includes(canonical),
        ),
      ).toBe(true)
      expect(
        db.statement.bind.mock.calls.some((values) =>
          values.includes(productUrl),
        ),
      ).toBe(false)
    },
  )

  it.each(['POST', 'PATCH'])(
    'keeps invalid URL validation for %s',
    async (method) => {
      const db = database()
      const response = await booksApp.request(
        method === 'POST' ? '/' : '/book',
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(method === 'POST' ? { isbn: '9784101010014' } : {}),
            title: '本',
            amazonProductUrl: 'invalid',
          }),
        },
        { DB: db },
      )
      expect(response.status).toBe(400)
      expect(db.batch).not.toHaveBeenCalled()
    },
  )

  it.each([{}, { amazonProductUrl: null }])(
    'preserves PATCH omission/clearing: %j',
    async (body) => {
      const db = database()
      const response = await booksApp.request(
        '/book',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        { DB: db },
      )
      expect(response.status).toBe(200)
      const update = db.prepare.mock.calls.find(([sql]) =>
        sql.startsWith('UPDATE book SET'),
      )
      expect(update?.[0].includes('amazon_product_url = ?')).toBe(
        'amazonProductUrl' in body,
      )
    },
  )
})

describe('book metadata normalization', () => {
  function bound(db: ReturnType<typeof database>) {
    return db.statement.bind.mock.calls.flat()
  }

  it.each(['POST', 'PATCH'])(
    'normalizes catalog-style values before %s persistence',
    async (method) => {
      const db = database()
      if (method === 'POST') db.statement.first.mockResolvedValueOnce(null)
      const response = await booksApp.request(
        method === 'POST' ? '/' : '/book',
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(method === 'POST' ? { isbn: '9784101010014' } : {}),
            title: '  ;吾輩は　猫である  ',
            publisher: '新潮社，',
            publishedDate: '200306',
            authors: [
              { name: '夏目, 漱石, 1867-1916', role: '著者' },
              { name: '夏目漱石', role: '著者' },
              { name: '鈴木一郎／訳', role: null },
            ],
          }),
        },
        { DB: db },
      )
      expect(response.status).toBe(method === 'POST' ? 201 : 200)
      const values = bound(db)
      // Titles keep their symbols; only whitespace is tidied.
      expect(values).toContain(';吾輩は 猫である')
      expect(values).toContain('新潮社')
      expect(values).toContain('2003-06')
      expect(values).toContain('夏目漱石')
      expect(values).toContain('鈴木一郎')
      expect(values).toContain('訳者')
      expect(values).not.toContain('夏目, 漱石, 1867-1916')
      const authorInserts = db.prepare.mock.calls.filter(([sql]) =>
        sql.startsWith('INSERT INTO book_author'),
      )
      expect(authorInserts).toHaveLength(2)
    },
  )

  it.each(['POST', 'PATCH'])(
    'rejects a title that is empty after normalization for %s',
    async (method) => {
      const db = database()
      if (method === 'POST') db.statement.first.mockResolvedValueOnce(null)
      const response = await booksApp.request(
        method === 'POST' ? '/' : '/book',
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(method === 'POST' ? { isbn: '9784101010014' } : {}),
            title: ' 　 ',
            seriesName: '新しいシリーズ',
          }),
        },
        { DB: db },
      )
      expect(response.status).toBe(400)
      expect(db.batch).not.toHaveBeenCalled()
      expect(
        db.prepare.mock.calls.some(([sql]) =>
          sql.startsWith('INSERT INTO book_series'),
        ),
      ).toBe(false)
    },
  )
})

describe('reading status, genre, and location', () => {
  function sqlIndex(db: ReturnType<typeof database>, prefix: string) {
    return db.prepare.mock.calls.findIndex(([sql]) =>
      sql.trimStart().startsWith(prefix),
    )
  }

  it('stores the status, genre, and an owned location on POST', async () => {
    const db = database()
    // ISBN duplicate check: none. Location lookup: not found, so it is created.
    db.statement.first.mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    const response = await booksApp.request(
      '/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isbn: '9784101010014',
          title: '本',
          readingStatus: 'reading',
          // Stored once each, in the fixed genre order.
          genres: ['light_novel', 'novel', 'novel'],
          locationName: ' リビングの本棚 ',
          // A client-supplied id must not be trusted.
          copies: [{ locationId: 'someone-elses-location' }],
        }),
      },
      { DB: db },
    )
    expect(response.status).toBe(201)
    const values = db.statement.bind.mock.calls.flat()
    expect(values).toContain('reading')
    expect(values).toContain('["novel","light_novel"]')
    expect(values).toContain('リビングの本棚')
    expect(values).not.toContain('someone-elses-location')
    expect(sqlIndex(db, 'INSERT INTO library_location')).toBeGreaterThan(-1)
  })

  it('stores the four price states of a new copy on POST', async () => {
    // Left out: the price code's 520 yen. Sent: kept as it is, null too.
    for (const [price, columns] of [
      [undefined, [520, null]],
      [null, [null, null]],
      ['none', [null, 'none']],
      ['unknown', [null, 'unknown']],
      [880, [880, null]],
    ] as const) {
      const db = database()
      db.statement.first.mockResolvedValueOnce(null)
      const response = await booksApp.request(
        '/',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            isbn: '9784101010014',
            title: '本',
            priceCode: '1929979005207',
            copies: [{ acquisitionCondition: 'new', purchasePrice: price }],
          }),
        },
        { DB: db },
      )
      expect(response.status).toBe(201)
      const insert = db.statement.bind.mock.calls.find((values) =>
        values.includes('paper'),
      )
      // After format, quantity, status, and condition.
      const at = insert!.indexOf('paper') + 4
      expect(insert!.slice(at, at + 2)).toEqual(columns)
    }
  })

  it('defaults new books to 積読 (unread)', async () => {
    const db = database()
    db.statement.first.mockResolvedValueOnce(null)
    const response = await booksApp.request(
      '/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isbn: '9784101010014', title: '本' }),
      },
      { DB: db },
    )
    expect(response.status).toBe(201)
    expect(db.statement.bind.mock.calls.flat()).toContain('unread')
  })

  it('rejects unknown statuses and genres', async () => {
    for (const body of [
      { readingStatus: 'lost' },
      { genres: ['poetry'] },
      { genres: 'novel' },
    ]) {
      const response = await booksApp.request(
        '/book',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        { DB: database() },
      )
      expect(response.status).toBe(400)
    }
  })

  it('leaves status, genre, and location unchanged when PATCH omits them', async () => {
    const db = database()
    const response = await booksApp.request(
      '/book',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '本' }),
      },
      { DB: db },
    )
    expect(response.status).toBe(200)
    const update = db.prepare.mock.calls.find(([sql]) =>
      sql.startsWith('UPDATE book SET'),
    )?.[0]
    expect(update).not.toContain('reading_status')
    expect(update).not.toContain('genre')
    expect(sqlIndex(db, 'UPDATE book_copy')).toBe(-1)
  })

  it('updates status, genre, and every copy location on PATCH', async () => {
    const db = database()
    const response = await booksApp.request(
      '/book',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          readingStatus: 'finished',
          genres: [],
          locationName: '寝室の棚',
        }),
      },
      { DB: db },
    )
    expect(response.status).toBe(200)
    const update = db.prepare.mock.calls.find(([sql]) =>
      sql.startsWith('UPDATE book SET'),
    )?.[0]
    expect(update).toContain('reading_status = ?')
    expect(update).toContain('genres = ?')
    expect(db.statement.bind.mock.calls.flat()).toContain('[]')
    expect(sqlIndex(db, 'UPDATE book_copy SET location_id')).toBeGreaterThan(-1)
    expect(db.statement.bind.mock.calls.flat()).toContain('finished')
  })

  it('lists the user’s locations', async () => {
    const db = database()
    db.statement.all
      // Not moved to encrypted storage.
      .mockResolvedValueOnce({ results: [] })
      .mockResolvedValueOnce({ results: [{ name: 'リビングの本棚' }] })
    const response = await booksApp.request('/locations', {}, { DB: db })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(['リビングの本棚'])
    expect(db.statement.bind).toHaveBeenCalledWith('owner')
  })
})
