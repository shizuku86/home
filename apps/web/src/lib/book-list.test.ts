import { describe, expect, it } from 'vitest'

import {
  activeFilterCount,
  parseBookListView,
  sharedView,
} from './book-list/book-list-view'
import { bookSuggestions } from './book-list/book-suggestions'
import { filterAndSortBooks } from './book-list/filter-books'
import {
  pickRandom,
  pickSeveral,
  readingCandidates,
} from './book-list/reading-draw'
import { newPurchaseTotal } from './book-list/totals'
import type { ListedBook } from './library-cache'

const book = (id: string, fields: Partial<ListedBook> = {}): ListedBook => ({
  id,
  isbn13: null,
  title: id,
  publisher: null,
  coverImageUrl: null,
  amazonUrl: null,
  amazonProductUrl: null,
  seriesName: null,
  volumeNumber: null,
  language: 'ja',
  tags: [],
  edition: null,
  authors: [],
  copies: [],
  ...fields,
})

const ids = (books: ListedBook[]) => books.map((value) => value.id)

describe('filterAndSortBooks', () => {
  const books = [
    book('a', {
      title: '葬送のフリーレン 10',
      seriesName: '葬送のフリーレン',
      volumeNumber: '10',
      authors: [{ name: '山田鐘人', role: '原作' }],
      readingStatus: 'reading',
      genres: ['manga'],
      locationName: '本棚',
      createdAt: '2026-11-01T00:00:00Z',
      publishedDate: '2023-03',
    }),
    book('b', {
      title: '葬送のフリーレン 2',
      seriesName: '葬送のフリーレン',
      volumeNumber: '2',
      readingStatus: 'finished',
      genres: ['manga'],
      createdAt: '2026-11-03T00:00:00Z',
      publishedDate: '2020-08',
    }),
    book('c', {
      title: 'WIND BREAKER 1',
      seriesName: 'WIND BREAKER',
      volumeNumber: '1',
      tags: ['不良'],
      genres: ['novel'],
      locationName: '押し入れ',
      createdAt: '2026-11-02T00:00:00Z',
    }),
  ]

  it('searches words across title, authors, and tags with width folding', () => {
    expect(ids(filterAndSortBooks(books, { q: 'ｗｉｎｄ 不良' }))).toEqual([
      'c',
    ])
    expect(ids(filterAndSortBooks(books, { q: '山田' }))).toEqual(['a'])
  })

  it('matches a book by any of its genres', () => {
    const both = book('both', { genres: ['novel', 'light_novel'] })
    expect(
      filterAndSortBooks([both, book('none')], { genre: ['light_novel'] }),
    ).toEqual([both])
  })

  it('keeps any of several values within one filter', () => {
    expect(
      ids(filterAndSortBooks(books, { status: ['unread', 'reading'] })),
    ).toEqual(['c', 'a'])
    expect(
      ids(filterAndSortBooks(books, { genre: ['manga', 'novel'] })),
    ).toEqual(['c', 'b', 'a'])
    expect(
      ids(filterAndSortBooks(books, { location: ['本棚', '押し入れ'] })),
    ).toEqual(['c', 'a'])
  })

  it('combines different filters, including unplaced books', () => {
    expect(
      ids(
        filterAndSortBooks(books, {
          genre: ['manga'],
          location: ['本棚'],
          unplaced: true,
        }),
      ),
    ).toEqual(['b', 'a'])
    expect(
      ids(filterAndSortBooks(books, { series: ['葬送のフリーレン'] })),
    ).toEqual(['b', 'a'])
    expect(
      filterAndSortBooks(books, {
        series: ['葬送のフリーレン'],
        genre: ['novel'],
      }),
    ).toEqual([])
  })

  it('sorts by series and volume by default', () => {
    expect(ids(filterAndSortBooks(books, {}))).toEqual(['c', 'b', 'a'])
  })

  it('puts unread or reading books first', () => {
    expect(ids(filterAndSortBooks(books, { sort: 'unreadFirst' }))).toEqual([
      'c',
      'b',
      'a',
    ])
    expect(ids(filterAndSortBooks(books, { sort: 'readingFirst' }))).toEqual([
      'a',
      'c',
      'b',
    ])
  })

  it('puts the highest rated first and unrated books last', () => {
    const rated = [
      book('low', { title: 'A', rating: 2 }),
      book('none', { title: 'B' }),
      book('high', { title: 'C', rating: 5 }),
    ]
    expect(ids(filterAndSortBooks(rated, { sort: 'rating' }))).toEqual([
      'high',
      'low',
      'none',
    ])
  })

  it('also sorts by registration, title, and release', () => {
    expect(ids(filterAndSortBooks(books, { sort: 'added' }))).toEqual([
      'b',
      'c',
      'a',
    ])
    expect(ids(filterAndSortBooks(books, { sort: 'title' }))).toEqual([
      'c',
      'b',
      'a',
    ])
    expect(ids(filterAndSortBooks(books, { sort: 'published' }))).toEqual([
      'a',
      'b',
      'c',
    ])
  })

  it('does not reorder the input array', () => {
    const input = [...books]
    filterAndSortBooks(input, { sort: 'title' })
    expect(ids(input)).toEqual(['a', 'b', 'c'])
  })

  it('counts active filters, not values', () => {
    expect(activeFilterCount({ q: 'x', sort: 'title' })).toBe(0)
    expect(
      activeFilterCount({ status: ['unread', 'reading'], unplaced: true }),
    ).toBe(2)
  })
})

describe('newPurchaseTotal', () => {
  it('adds price × quantity of copies bought new', () => {
    const copy = (
      acquisitionCondition: 'new' | 'used' | 'unknown',
      purchasePrice: number | null,
      quantity = 1,
    ) => ({ acquisitionCondition, purchasePrice, quantity })
    expect(
      newPurchaseTotal([
        book('a', { copies: [copy('new', 500, 2), copy('used', 100)] }),
        book('b', { copies: [copy('new', null)] }),
        book('c', { copies: [copy('unknown', 900)] }),
      ]),
    ).toEqual({ total: 1000, copies: 3, unpriced: 1, unknown: 0 })
  })

  it('counts neither 価格なし nor 価格不明 as a price to enter', () => {
    const copy = (priceStatus: 'none' | 'unknown' | null) => ({
      acquisitionCondition: 'new' as const,
      purchasePrice: null,
      priceStatus,
      quantity: 1,
    })
    expect(
      newPurchaseTotal([
        book('a', { copies: [copy('none'), copy('unknown'), copy(null)] }),
      ]),
    ).toEqual({ total: 0, copies: 3, unpriced: 1, unknown: 1 })
  })
})

describe('purchase filters', () => {
  const copy = (
    acquisitionCondition: 'new' | 'used' | 'unknown',
    purchasePrice: number | null,
  ) => ({ acquisitionCondition, purchasePrice, quantity: 1 })
  const books = [
    book('newPriced', { copies: [copy('new', 500)] }),
    book('newUnpriced', { copies: [copy('new', null)] }),
    // A priced new copy and an unpriced used one: not a new unpriced copy.
    book('mixed', { copies: [copy('new', 500), copy('used', null)] }),
    book('usedUnpriced', { copies: [copy('used', null)] }),
  ]

  it('matches condition and price on the same copy', () => {
    expect(
      ids(
        filterAndSortBooks(books, { condition: ['new'], price: ['unpriced'] }),
      ),
    ).toEqual(['newUnpriced'])
  })

  it('filters by either one alone', () => {
    expect(
      ids(filterAndSortBooks(books, { price: ['unpriced'] })).sort(),
    ).toEqual(['mixed', 'newUnpriced', 'usedUnpriced'])
    expect(
      ids(filterAndSortBooks(books, { condition: ['used'] })).sort(),
    ).toEqual(['mixed', 'usedUnpriced'])
    expect(activeFilterCount({ condition: ['new'], price: ['priced'] })).toBe(2)
  })
})

describe('readingCandidates', () => {
  const vol = (
    id: string,
    seriesName: string | null,
    volumeNumber: string | null,
    readingStatus: ListedBook['readingStatus'] = 'unread',
  ) => book(id, { seriesName, volumeNumber, readingStatus })

  it('keeps only the lowest volume of each consecutive run', () => {
    const books = [
      vol('n3', 'NARUTO', '3'),
      vol('n4', 'NARUTO', '4', 'reading'),
      vol('n5', 'NARUTO', '5'),
      vol('n6', 'NARUTO', '6', 'finished'),
      vol('n9', 'NARUTO', '9'),
      vol('n10', 'NARUTO', '10'),
      vol('d1', 'ダイ', '1'),
    ]
    expect(ids(readingCandidates(books))).toEqual(['n3', 'n9', 'd1'])
  })

  it('offers books without a series or numeric volume on their own', () => {
    const books = [
      vol('x', null, null),
      vol('top', '細雪', '上'),
      vol('done', null, null, 'finished'),
      vol('gaveUp', null, null, 'abandoned'),
    ]
    expect(ids(readingCandidates(books)).sort()).toEqual(['top', 'x'])
  })

  it('picks one candidate, or none from an empty list', () => {
    expect(pickRandom(['a', 'b', 'c'], () => 0.99)).toBe('c')
    expect(pickRandom(['a', 'b'], () => 0)).toBe('a')
    expect(pickRandom([], () => 0.5)).toBeNull()
    expect(pickSeveral(['a', 'b', 'c'], 2, () => 0)).toEqual(['a', 'b'])
    expect(pickSeveral(['a', 'b'], 5, () => 0.99).sort()).toEqual(['a', 'b'])
    expect(pickSeveral([], 3)).toEqual([])
  })
})

describe('parseBookListView', () => {
  const options = { statuses: ['unread', 'reading'], genres: ['manga'] }

  it('accepts lists and older single values, dropping unknown ones', () => {
    expect(
      parseBookListView(
        {
          q: '  ',
          status: ['unread', 'lost', 'unread'],
          genre: 'manga',
          series: ['NARUTO', ''],
          sort: 'random',
          layout: 'grid',
          x: 1,
        },
        options,
      ),
    ).toEqual({
      q: undefined,
      status: ['unread'],
      genre: ['manga'],
      location: undefined,
      unplaced: undefined,
      series: ['NARUTO'],
      condition: undefined,
      price: undefined,
      sort: undefined,
      layout: undefined,
    })
  })

  it('accepts purchase condition and price filters', () => {
    expect(
      parseBookListView(
        { condition: ['new', 'broken'], price: 'unpriced' },
        options,
      ),
    ).toMatchObject({ condition: ['new'], price: ['unpriced'] })
  })

  it('keeps explicit layouts and non-default sorts', () => {
    expect(
      parseBookListView({ layout: 'card', sort: 'readingFirst' }, options),
    ).toMatchObject({ layout: 'card', sort: 'readingFirst' })
    expect(parseBookListView({ sort: 'series' }, options).sort).toBeUndefined()
  })
})

describe('bookSuggestions', () => {
  it('lists each name once, from the most recently updated book first', () => {
    const older = book('a', {
      seriesName: 'シリーズA',
      tags: ['小説'],
      authors: [{ name: '著者A', role: '著者' }],
      locationName: '本棚',
      updatedAt: '2026-01-01T00:00:00Z',
    })
    const newer = book('b', {
      seriesName: 'シリーズB',
      tags: ['漫画', '小説'],
      authors: [{ name: '著者B', role: '著者' }],
      temporaryLocation: '鞄の中',
      copies: [
        { quantity: 1, acquisitionCondition: 'new', locationName: '机' },
      ],
      updatedAt: '2026-02-01T00:00:00Z',
    })
    expect(bookSuggestions([older, newer, book('c')])).toEqual({
      series: ['シリーズB', 'シリーズA'],
      tags: ['漫画', '小説'],
      locations: ['机', '本棚'],
      authors: ['著者B', '著者A'],
    })
  })
})

describe('a shared shelf’s view', () => {
  it('drops what only the owner’s copies have', () => {
    expect(
      sharedView({
        q: '本',
        status: ['finished'],
        location: ['書斎'],
        unplaced: true,
        condition: ['new'],
        price: ['priced'],
        cover: ['check'],
        amazon: ['other'],
        sort: 'updated',
        layout: 'table',
      }),
    ).toEqual({ q: '本', status: ['finished'], layout: 'table' })
    expect(sharedView({ sort: 'added' })).toEqual({ sort: 'added' })
  })
})
