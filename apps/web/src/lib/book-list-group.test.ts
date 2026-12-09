import { describe, expect, it } from 'vitest'

import {
  activeFilterCount,
  parseBookListView,
} from './book-list/book-list-view'
import { coverState } from './book-list/cover-state'
import { filterAndSortBooks } from './book-list/filter-books'
import { summarizeRatings } from '../../../shared/ratings'
import { groupBySeries, volumeRange } from '../../../shared/series-groups'
import { tableColumns } from './book-list/table-columns'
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

const volume = (series: string, number: number, rating?: number) =>
  book(`${series}${number}`, {
    title: `${series} ${number}`,
    seriesName: series,
    volumeNumber: String(number),
    rating: rating ?? null,
  })

describe('summarizeRatings', () => {
  it('is null when nothing is rated', () => {
    expect(summarizeRatings([volume('A', 1), volume('A', 2)])).toBeNull()
  })

  it('shows one value when every rated volume agrees', () => {
    expect(
      summarizeRatings([volume('A', 1, 4), volume('A', 2, 4), volume('A', 3)]),
    ).toEqual({ kind: 'same', value: 4, rated: 2 })
  })

  it('shows the lowest, highest, and average of differing scores', () => {
    expect(
      summarizeRatings([
        volume('A', 1, 3),
        volume('A', 2, 4.5),
        volume('A', 3, 4),
        volume('A', 4),
      ]),
    ).toEqual({ kind: 'spread', min: 3, max: 4.5, average: 3.8, rated: 3 })
  })
})

describe('groupBySeries', () => {
  const books = [
    volume('NARUTO', 1, 4),
    volume('NARUTO', 2, 4),
    volume('NARUTO', 3, 4),
    book('alone'),
    volume('ONE', 5),
  ]

  it('collapses a series into one entry led by its lowest volume', () => {
    const entries = groupBySeries(books)
    expect(entries.map((entry) => entry.kind)).toEqual([
      'series',
      'book',
      'book',
    ])
    const [naruto] = entries
    if (naruto.kind !== 'series') throw new Error('not a series')
    expect(naruto.seriesName).toBe('NARUTO')
    expect(naruto.books.map((value) => value.id)).toEqual([
      'NARUTO1',
      'NARUTO2',
      'NARUTO3',
    ])
    expect(naruto.rating).toEqual({ kind: 'same', value: 4, rated: 3 })
    expect(volumeRange(naruto.books)).toBe('1〜3巻')
  })

  it('places each series where its first book appears in the order given', () => {
    const reversed = [...books].reverse()
    const entries = groupBySeries(reversed)
    expect(
      entries.map((entry) =>
        entry.kind === 'series' ? entry.seriesName : entry.book.id,
      ),
    ).toEqual(['ONE5', 'alone', 'NARUTO'])
    // The representative is still the lowest volume.
    const naruto = entries[2]
    expect(naruto.kind === 'series' && naruto.books[0].id).toBe('NARUTO1')
  })

  it('collapses a novel series without volume numbers, 上 before 下', () => {
    const novel = (id: string, volumeNumber: string) =>
      book(id, {
        title: `竜の道${volumeNumber}`,
        seriesName: '竜の道',
        volumeNumber,
        genres: ['novel'],
      })
    const entries = groupBySeries([
      novel('shoryu', '昇龍篇'),
      novel('ge', '下'),
      novel('jo', '上'),
    ])
    expect(entries).toHaveLength(1)
    const [group] = entries
    expect(
      group.kind === 'series' && group.books.map((item) => item.id),
    ).toEqual(['jo', 'ge', 'shoryu'])
    // Manga collapse even when a volume has no number (特装版).
    const manga = [
      book('m1', { seriesName: 'M', genres: ['manga'], volumeNumber: '1' }),
      book('m2', {
        seriesName: 'M',
        genres: ['manga'],
        volumeNumber: '特装版',
      }),
    ]
    expect(groupBySeries(manga).map((entry) => entry.kind)).toEqual(['series'])
  })

  it('filters by label, publisher, and any author', () => {
    const shelf = [
      book('a', {
        publisher: 'KADOKAWA',
        label: '角川文庫',
        authors: [{ name: '甲' }],
      }),
      book('b', {
        publisher: '集英社',
        authors: [{ name: '乙' }, { name: '甲' }],
      }),
      book('c', { publisher: '集英社', authors: [{ name: '丙' }] }),
    ]
    const ids = (view: Parameters<typeof filterAndSortBooks>[1]) =>
      filterAndSortBooks(shelf, view).map((item) => item.id)
    expect(ids({ publisher: ['集英社'] })).toEqual(['b', 'c'])
    expect(ids({ label: ['角川文庫'] })).toEqual(['a'])
    expect(activeFilterCount({ label: ['角川文庫'] })).toBe(1)
    expect(ids({ author: ['甲'] })).toEqual(['a', 'b'])
    expect(ids({ publisher: ['集英社'], author: ['甲'] })).toEqual(['b'])
    expect(activeFilterCount({ publisher: ['集英社'], author: ['甲'] })).toBe(2)
    expect(
      parseBookListView(
        { label: '角川文庫', publisher: '集英社', author: ['甲', '乙'] },
        { statuses: [], genres: [] },
      ),
    ).toMatchObject({
      label: ['角川文庫'],
      publisher: ['集英社'],
      author: ['甲', '乙'],
    })
  })

  it('keeps every volume of a series chosen in the series filter', () => {
    expect(
      groupBySeries(books, ['NARUTO']).every((entry) => entry.kind === 'book'),
    ).toBe(true)
  })
})

describe('rating filter', () => {
  const books = [
    book('low', { rating: 2 }),
    book('mid', { rating: 3.5 }),
    book('high', { rating: 4.8 }),
    book('none'),
  ]
  const ids = (view: Parameters<typeof filterAndSortBooks>[1]) =>
    filterAndSortBooks(books, view)
      .map((value) => value.id)
      .sort()

  it('keeps scores within the range, each end optional', () => {
    expect(ids({ ratingMin: 3.5 })).toEqual(['high', 'mid'])
    expect(ids({ ratingMax: 3.5 })).toEqual(['low', 'mid'])
    expect(ids({ ratingMin: 3, ratingMax: 4 })).toEqual(['mid'])
  })

  it('keeps unrated books only when asked', () => {
    expect(ids({ unrated: true })).toEqual(['none'])
    expect(ids({ ratingMin: 4.5, unrated: true })).toEqual(['high', 'none'])
    expect(activeFilterCount({ ratingMin: 3, unrated: true })).toBe(1)
  })

  it('reads the range and grouping from the URL', () => {
    const options = { statuses: [], genres: [] }
    expect(
      parseBookListView(
        { ratingMin: '3.5', ratingMax: 9, unrated: 'true', ungrouped: true },
        options,
      ),
    ).toMatchObject({
      ratingMin: 3.5,
      ratingMax: undefined,
      unrated: true,
      group: 'book',
    })
  })

  it('reads the grouping, and the older links that named it', () => {
    const options = { statuses: [], genres: [] }
    const group = (search: Record<string, unknown>) =>
      parseBookListView(search, options).group
    expect(group({ group: 'series' })).toBe('series')
    expect(group({ group: 'book' })).toBe('book')
    expect(group({ group: 'shelf' })).toBeUndefined()
    expect(group({ grouped: 'true' })).toBe('series')
    expect(group({ ungrouped: true })).toBe('book')
    expect(group({})).toBeUndefined()
  })

  it('keeps a sort the address names, even the usual one', () => {
    const options = { statuses: [], genres: [] }
    expect(parseBookListView({ sort: 'series' }, options).sort).toBe('series')
  })
})

describe('tableColumns', () => {
  it('keeps the title first and puts the sorted column next to it', () => {
    expect(tableColumns().slice(0, 3)).toEqual(['title', 'series', 'label'])
    expect(tableColumns('title')[0]).toBe('title')
    expect(tableColumns('rating').slice(0, 2)).toEqual(['title', 'rating'])
    expect(tableColumns('readingFirst').slice(0, 2)).toEqual([
      'title',
      'status',
    ])
    expect(tableColumns('published')[1]).toBe('published')
  })

  it('shows registration and update dates only when sorting by them', () => {
    expect(tableColumns()).not.toContain('added')
    expect(tableColumns('added').slice(0, 2)).toEqual(['title', 'added'])
    expect(tableColumns('updated')).not.toContain('added')
    // Each column appears once.
    const columns = tableColumns('rating')
    expect(new Set(columns).size).toBe(columns.length)
  })
})

describe('cover filter', () => {
  const shelf = [
    book('isbn', {
      coverImageUrl:
        'https://images-na.ssl-images-amazon.com/images/P/4088838246.09.LZZZZZZZ.jpg',
    }),
    book('pasted', {
      coverImageUrl:
        'https://m.media-amazon.com/images/I/81HwX3pV48L._SL1329_.jpg',
    }),
    book('google', {
      coverImageUrl:
        'https://books.google.com/books/content?id=TS560gEACAAJ&printsec=frontcover&img=1',
    }),
    book('openbd', {
      coverImageUrl: 'https://cover.openbd.jp/9784041099124.jpg',
    }),
    book('fake', { coverImageUrl: 'https://amazon.example.com/a.jpg' }),
    book('none'),
  ]

  it('counts Amazon covers and approved ones as good', () => {
    expect(shelf.map(coverState)).toEqual([
      'good',
      'good',
      'check',
      'check',
      'check',
      'none',
    ])
    // openBD's cover, judged good by hand.
    expect(coverState({ ...shelf[3], coverApproved: true })).toBe('good')
  })

  it('finds the books whose cover is worth checking', () => {
    const ids = filterAndSortBooks(shelf, { cover: ['check', 'none'] }).map(
      (item) => item.id,
    )
    expect(ids.sort()).toEqual(['fake', 'google', 'none', 'openbd'])
    expect(activeFilterCount({ cover: ['check', 'none'] })).toBe(1)
    expect(
      parseBookListView(
        { cover: ['check', 'none', 'other'] },
        { statuses: [], genres: [] },
      ).cover,
    ).toEqual(['check', 'none'])
  })
})
