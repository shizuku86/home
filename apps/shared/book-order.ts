import type { ReadingStatus } from './book-classification'
import { sharedLanguage } from './shared-language'
import { textIn } from './text-of'
import booksText from './text/books.gen'

// How a list of books is ordered: in the library, on a shelf others see,
// and on a public page (portfolio.shizuku86.com), the same way.

const say = textIn(booksText, sharedLanguage)

/** Each order's name, read when shown. */
export const bookSorts = {
  get series() {
    return say('sort.series')
  },
  get unreadFirst() {
    return say('sort.unread-first')
  },
  get readingFirst() {
    return say('sort.reading-first')
  },
  get rating() {
    return say('sort.rating')
  },
  get added() {
    return say('sort.added')
  },
  get updated() {
    return say('sort.updated')
  },
  get title() {
    return say('sort.title')
  },
  get published() {
    return say('sort.published')
  },
}
export type BookSort = keyof typeof bookSorts
export const defaultSort: BookSort = 'series'

/** Sorts by what only the owner has, left out of a shelf others see. */
export const ownerSorts = new Set<BookSort>(['updated'])

/** What the order reads of a book; a shelf's books lack the owner-only parts. */
export interface OrderedBook {
  title: string
  seriesName?: string | null
  volumeNumber?: string | null
  readingStatus?: string | null
  rating?: number | null
  /** When it was added (a day or a time): 登録が新しい順. */
  createdAt?: string | null
  updatedAt?: string | null
  publishedDate?: string | null
  magazine?: {
    year: number
    issue: number
    week: number | null
    extra: boolean
  } | null
}

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' })

/** Newest first; books without the value keep their place at the end. */
function byDateDesc(read: (book: OrderedBook) => string | null | undefined) {
  return (a: OrderedBook, b: OrderedBook) => {
    const left = read(a) ?? ''
    const right = read(b) ?? ''
    if (!left || !right) return left ? -1 : right ? 1 : 0
    return left < right ? 1 : left > right ? -1 : 0
  }
}

/** The numeric volume, or NaN for `上`, `特装版`, or none. */
export function volumeOf(book: OrderedBook) {
  const text = (book.volumeNumber ?? '').normalize('NFKC').trim()
  return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : Number.NaN
}

/** A book's reading status; 積読 when it has none. */
export const readingStatusOf = (book: {
  readingStatus?: ReadingStatus | null
}): ReadingStatus => book.readingStatus ?? 'unread'

/** 上 before 中 before 下, like 1, 2, 3. */
const volumeWords: Partial<Record<string, number>> = {
  上: 1,
  上巻: 1,
  前: 1,
  前編: 1,
  前篇: 1,
  中: 2,
  中巻: 2,
  中編: 2,
  中篇: 2,
  下: 3,
  下巻: 3,
  後: 3,
  後編: 3,
  後篇: 3,
}

/** The volume's place in its series: numbers, then 上・中・下. */
function volumeOrder(book: OrderedBook) {
  const number = volumeOf(book)
  if (!Number.isNaN(number)) return number
  const word = (book.volumeNumber ?? '').normalize('NFKC').trim()
  return volumeWords[word] ?? Number.NaN
}

/** A magazine issue's place among the issues: by year, month and week. */
function issueOrder(book: OrderedBook) {
  const m = book.magazine
  return m
    ? m.year * 10000 + m.issue * 100 + (m.week ?? 0) * 10 + (m.extra ? 1 : 0)
    : undefined
}

/** By series (or title), then issue, then volume, then title. */
export function bySeries(a: OrderedBook, b: OrderedBook) {
  const sameSeries = collator.compare(
    a.seriesName ?? a.title,
    b.seriesName ?? b.title,
  )
  if (sameSeries) return sameSeries
  const [p, q] = [issueOrder(a), issueOrder(b)]
  if (p !== undefined && q !== undefined && p !== q) return p - q
  const [x, y] = [volumeOrder(a), volumeOrder(b)]
  if (!Number.isNaN(x) || !Number.isNaN(y)) {
    if (Number.isNaN(x)) return 1
    if (Number.isNaN(y)) return -1
    if (x !== y) return x - y
  }
  return collator.compare(a.title, b.title)
}

/** Books with the given status first, then by series and volume. */
function statusFirst(first: ReadingStatus) {
  return (a: OrderedBook, b: OrderedBook) => {
    const rank = (book: OrderedBook) =>
      (book.readingStatus ?? 'unread') === first ? 0 : 1
    return rank(a) - rank(b) || bySeries(a, b)
  }
}

/** How each sort orders the books. */
export const bookCompare: Record<
  BookSort,
  (a: OrderedBook, b: OrderedBook) => number
> = {
  series: bySeries,
  unreadFirst: statusFirst('unread'),
  readingFirst: statusFirst('reading'),
  // Highest first; unrated books last, each group by series and volume.
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || bySeries(a, b),
  added: byDateDesc((book) => book.createdAt),
  updated: byDateDesc((book) => book.updatedAt),
  title: (a, b) => collator.compare(a.title, b.title),
  published: byDateDesc((book) => book.publishedDate),
}
