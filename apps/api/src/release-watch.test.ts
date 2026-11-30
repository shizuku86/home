import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  checkAllReleases,
  checkReleases,
  dailySearchesPerUser,
  isRecent,
  matchesWatch,
  parseGoogleReleases,
  reserveSearches,
} from './release-watch'
import type { FoundRelease } from './release-watch'

const today = new Date('2026-11-29T00:00:00Z')

const release = (patch: Partial<FoundRelease> = {}): FoundRelease => ({
  isbn13: '9784098540877',
  title: 'ミハルの戦場 5',
  authors: ['作者A'],
  publisher: '小学館',
  publishedDate: '2026-12-10',
  coverImageUrl: null,
  ...patch,
})

describe('matchesWatch', () => {
  it('needs the series name in the title', () => {
    const watch = { id: 'w', kind: 'series' as const, query: 'ミハルの戦場' }
    expect(matchesWatch(watch, release())).toBe(true)
    expect(matchesWatch(watch, release({ title: 'ミハル 画集' }))).toBe(false)
  })

  it('needs an exact author name, ignoring spaces and width', () => {
    const watch = { id: 'w', kind: 'author' as const, query: '知念実希人' }
    expect(matchesWatch(watch, release({ authors: ['知念 実希人'] }))).toBe(
      true,
    )
    expect(matchesWatch(watch, release({ authors: ['知念'] }))).toBe(false)
  })
})

describe('isRecent', () => {
  it.each([
    ['2026-12-10', true], // upcoming
    ['2026-10-01', true],
    ['2026-08-31', true], // exactly 90 days ago
    ['2026-08-30', false], // older than 90 days
    ['2026-09', true], // partial dates use their last day
    ['2026', true],
    ['2025', false],
    [null, false],
  ])('%s → %s', (date, expected) => {
    expect(isRecent(date, today)).toBe(expected)
  })
})

describe('parseGoogleReleases', () => {
  it('keeps items with an ISBN-13 and joins the subtitle', () => {
    expect(
      parseGoogleReleases({
        items: [
          {
            volumeInfo: {
              title: '新刊',
              subtitle: '副題',
              authors: ['著者'],
              publishedDate: '20261210',
              industryIdentifiers: [
                { type: 'ISBN_13', identifier: '9784000000001' },
              ],
            },
          },
          { volumeInfo: { title: 'ISBN なし' } },
        ],
      }),
    ).toEqual([
      {
        isbn13: '9784000000001',
        title: '新刊 副題',
        authors: ['著者'],
        publisher: null,
        publishedDate: '2026-12-10',
        coverImageUrl: null,
      },
    ])
    expect(parseGoogleReleases({})).toEqual([])
  })
})

describe('checkReleases', () => {
  afterEach(() => vi.unstubAllGlobals())

  type Row = { searches: number; last_manual_at: number }

  function database(
    watches: { id: string; kind: string; query: string }[],
    { check = { searches: 0, last_manual_at: 0 }, casChanges = 1 } = {},
  ) {
    const prepared: {
      sql: string
      bind: ReturnType<typeof vi.fn>
    }[] = []
    const prepare = vi.fn((sql: string) => {
      const statement = {
        sql,
        bind: vi.fn((..._values: unknown[]) => statement),
        all: vi.fn(() => {
          if (sql.includes('FROM release_watch'))
            return Promise.resolve({ results: watches })
          if (sql.includes('SELECT isbn13 FROM book'))
            return Promise.resolve({ results: [{ isbn13: '9784000000002' }] })
          return Promise.resolve({ results: [] })
        }),
        first: vi.fn(() => {
          if (sql.includes('COUNT(*)'))
            return Promise.resolve({ count: watches.length })
          if (sql.includes('FROM release_check')) return Promise.resolve(check)
          return Promise.resolve(null)
        }),
        run: vi.fn(() => Promise.resolve({ meta: { changes: casChanges } })),
      }
      prepared.push(statement)
      return statement
    })
    const batch = vi.fn((statements: unknown[]) =>
      Promise.resolve(statements.map(() => ({ meta: { changes: 1 } }))),
    )
    const bound = () => prepared.flatMap((s) => s.bind.mock.calls.flat())
    const sqls = () => prepared.map((s) => s.sql)
    return { DB: { prepare, batch }, bound, sqls }
  }

  const googlePayload = {
    items: [
      // New volume of the watched series.
      {
        volumeInfo: {
          title: 'ミハルの戦場 5',
          publishedDate: '2026-12-10',
          industryIdentifiers: [
            { type: 'ISBN_13', identifier: '9784000000001' },
          ],
        },
      },
      // Already owned.
      {
        volumeInfo: {
          title: 'ミハルの戦場 4',
          publishedDate: '2026-11-01',
          industryIdentifiers: [
            { type: 'ISBN_13', identifier: '9784000000002' },
          ],
        },
      },
      // Too old.
      {
        volumeInfo: {
          title: 'ミハルの戦場 1',
          publishedDate: '2023-01-01',
          industryIdentifiers: [
            { type: 'ISBN_13', identifier: '9784000000003' },
          ],
        },
      },
    ],
  }

  const env = (db: ReturnType<typeof database>) =>
    ({ DB: db.DB, GOOGLE_BOOKS_API_KEY: 'key' }) as never

  it('stores only recent, unowned matches and marks the watch checked', async () => {
    const fetchMock = vi.fn((_url: string) =>
      Promise.resolve(new Response(JSON.stringify(googlePayload))),
    )
    vi.stubGlobal('fetch', fetchMock)
    const db = database([
      { id: 'watch', kind: 'series', query: 'ミハルの戦場' },
    ])
    expect(await checkReleases(env(db), 'owner', { today })).toEqual({
      status: 'checked',
      added: 1,
      searches: 1,
    })
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.searchParams.get('q')).toBe('intitle:"ミハルの戦場"')
    expect(url.searchParams.get('orderBy')).toBe('newest')
    expect(
      db
        .sqls()
        .filter((sql) => sql.includes('INSERT OR IGNORE INTO release_item')),
    ).toHaveLength(1)
    expect(db.bound()).toContain('9784000000001')
    expect(db.bound()).not.toContain('9784000000002')
    expect(db.bound()).not.toContain('9784000000003')
    expect(
      db
        .sqls()
        .some((sql) =>
          sql.startsWith('UPDATE release_watch SET last_checked_at'),
        ),
    ).toBe(true)
  })

  it('skips a failing watch and keeps going', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('{}', { status: 500 }))
        .mockResolvedValueOnce(new Response(JSON.stringify(googlePayload))),
    )
    const db = database([
      { id: 'a', kind: 'author', query: '誰か' },
      { id: 'b', kind: 'series', query: 'ミハルの戦場' },
    ])
    expect(await checkReleases(env(db), 'owner', { today })).toMatchObject({
      status: 'checked',
      added: 1,
    })
  })

  it('does nothing without a Google Books key', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const db = database([])
    expect(
      await checkReleases({ DB: db.DB } as never, 'owner', { today }),
    ).toEqual({ status: 'disabled' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(db.DB.prepare).not.toHaveBeenCalled()
  })

  it('throttles manual checks to one per ten minutes', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const db = database([{ id: 'w', kind: 'series', query: 'x' }], {
      check: { searches: 1, last_manual_at: today.getTime() - 4 * 60_000 },
    })
    expect(
      await checkReleases(env(db), 'owner', { today, manual: true }),
    ).toEqual({ status: 'cooldown', retryAfterSeconds: 360 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops when the daily budget is used up', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const db = database([{ id: 'w', kind: 'series', query: 'x' }], {
      check: { searches: dailySearchesPerUser, last_manual_at: 0 },
    })
    expect(await checkReleases(env(db), 'owner', { today })).toEqual({
      status: 'exhausted',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('lets only one of two concurrent checks spend the budget', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    // The compare-and-set UPDATE matched no row: another check got there first.
    const db = database([{ id: 'w', kind: 'series', query: 'x' }], {
      casChanges: 0,
    })
    expect(await checkReleases(env(db), 'owner', { today })).toEqual({
      status: 'busy',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('reserveSearches', () => {
  it('caps the reservation by what is left today', async () => {
    const statement = {
      bind: vi.fn(() => statement),
      first: vi.fn().mockResolvedValue({
        searches: dailySearchesPerUser - 5,
        last_manual_at: 0,
      }),
      run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
    }
    const db = {
      prepare: vi.fn(() => statement),
      batch: vi.fn().mockResolvedValue([]),
    }
    expect(
      await reserveSearches(db as never, 'owner', 40, {
        manual: false,
        now: today.getTime(),
      }),
    ).toEqual({ status: 'reserved', searches: 5 })
    // The day resets before reading, and the UPDATE is conditional.
    expect(statement.bind).toHaveBeenCalledWith(
      '2026-11-29',
      'owner',
      '2026-11-29',
    )
    expect(statement.bind).toHaveBeenLastCalledWith(
      5,
      0,
      'owner',
      '2026-11-29',
      dailySearchesPerUser - 5,
      0,
    )
  })
})

describe('checkAllReleases', () => {
  it('starts with the users whose watches waited longest', async () => {
    const all = vi.fn().mockResolvedValue({ results: [] })
    const prepare = vi.fn(() => ({ all }))
    await checkAllReleases({ DB: { prepare } } as never)
    const [sql] = prepare.mock.calls[0] as unknown as [string]
    expect(sql).toContain('ORDER BY MIN(w.last_checked_at) IS NOT NULL')
    expect(sql).toContain('w.enabled = 1')
  })
})
