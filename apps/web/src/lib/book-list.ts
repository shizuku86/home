import { amazonLinkState } from '../../../shared/book-metadata'
import type { AmazonLinkState } from '../../../shared/book-metadata'
import { isValidRating } from '../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../shared/book-classification'
import type { ListedBook } from './library-cache'

export const bookSorts = {
  series: 'シリーズ・巻順',
  unreadFirst: '積読を上に',
  readingFirst: '読書中を上に',
  rating: '評価が高い順',
  added: '登録が新しい順',
  updated: '更新が新しい順',
  title: 'タイトル順',
  published: '発売日が新しい順',
} as const
export type BookSort = keyof typeof bookSorts
export const defaultSort: BookSort = 'series'

/** Cards, a text table, or a wall of large covers (書影). */
export type BookLayout = 'card' | 'table' | 'cover'
export const bookLayouts: readonly BookLayout[] = ['card', 'table', 'cover']

export type AcquisitionCondition =
  ListedBook['copies'][number]['acquisitionCondition']
export const acquisitionConditionLabels: Record<AcquisitionCondition, string> =
  {
    new: '新品',
    used: '中古',
    unknown: '不明',
  }
export const acquisitionConditions = Object.keys(
  acquisitionConditionLabels,
) as AcquisitionCondition[]

/**
 * 価格なし (a gift) and 価格不明 (forgotten) are settled answers; only
 * 未入力 is a price still to be filled in.
 */
export const priceStates = {
  priced: '入力済み',
  none: '価格なし',
  unknown: '価格不明',
  unpriced: '未入力',
} as const
export type PriceState = keyof typeof priceStates

/**
 * Whether a book's cover is a good one. A cover the user judged good is;
 * so is Amazon's, which is sharp. Any other (Google Books, openBD) is to be
 * checked by hand, like a missing one.
 */
export const coverStates = {
  good: '良い書影',
  check: '要確認',
  none: 'なし',
} as const
export type CoverState = keyof typeof coverStates

/** Whether the Amazon page is the ISBN's own (see `amazonLinkState`). */
export const amazonLinkStates = {
  isbn: 'ISBNの商品',
  other: '別の商品',
  none: 'なし',
} as const

export function isAmazonCover(url: string) {
  try {
    const host = new URL(url).hostname
    return /(^|\.)(media-amazon\.com|ssl-images-amazon\.com)$/.test(host)
  } catch {
    return false
  }
}

export function coverState(
  book: Pick<ListedBook, 'coverImageUrl' | 'coverApproved'>,
): CoverState {
  const url = book.coverImageUrl
  if (!url) return 'none'
  return book.coverApproved || isAmazonCover(url) ? 'good' : 'check'
}

/**
 * Names to suggest while typing, from the books already loaded, the names
 * of the most recently updated books first. Close to the order of the
 * suggestion APIs, but not the same: those order places by when a copy or
 * place changed, so editing only a title moves its places up here alone.
 * Suggestions are only a help in typing, and building them here spares
 * four database reads on every visit.
 */
export function bookSuggestions(books: ListedBook[]) {
  const recent = [...books].sort((a, b) =>
    (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
  )
  const unique = (values: (string | null | undefined)[]) => [
    ...new Set(values.filter((value): value is string => !!value)),
  ]
  return {
    series: unique(recent.map((book) => book.seriesName)),
    tags: unique(recent.flatMap((book) => book.tags)),
    locations: unique(recent.flatMap(bookLocations)),
    authors: unique(
      recent.flatMap((book) => book.authors.map((author) => author.name)),
    ),
  }
}

/** Every place a book is kept: each copy can be somewhere else. */
/** Places offered for a book that is out of its usual place for now. */
export const temporaryPlaces = ['鞄の中', '車の中', 'トイレ', '寝室', '職場']

export function bookLocations(book: ListedBook) {
  const names = book.copies.map((copy) => copy.locationName)
  return [...new Set([book.locationName, ...names].filter(Boolean))].map(String)
}

/**
 * The list's view, kept in the URL. Each filter holds the values to keep;
 * several values in one filter match any of them (積読 or 読書中), and
 * different filters must all match.
 */
export interface BookListView {
  q?: string
  status?: ReadingStatus[]
  genre?: BookGenre[]
  location?: string[]
  /** Also keep books with no storage location on any copy. */
  unplaced?: boolean
  series?: string[]
  /** The imprint, such as `角川文庫`. */
  label?: string[]
  publisher?: string[]
  /** Any of the book's contributors. */
  author?: string[]
  /** How a copy was bought. Checked together with `price` per copy. */
  condition?: AcquisitionCondition[]
  /** Whether a copy's purchase price is filled in. */
  price?: PriceState[]
  /** Where the saved cover comes from. */
  cover?: CoverState[]
  /** Whether the Amazon page is the ISBN's own. */
  amazon?: AmazonLinkState[]
  /** Lowest and highest score to keep, 1.0–5.0. */
  ratingMin?: number
  ratingMax?: number
  /** Also keep books without a score. */
  unrated?: boolean
  /** Show each series once, by its lowest volume. */
  grouped?: boolean
  sort?: BookSort
  /** Unset follows the screen: a table on phones, cards elsewhere. */
  layout?: BookLayout
}

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' })

/** Lowercase and fold full-width forms so `ＷＩＮＤ` finds `WIND`. */
function fold(value: string) {
  return value.normalize('NFKC').toLowerCase()
}

function searchText(book: ListedBook) {
  return fold(
    [
      book.title,
      book.seriesName,
      book.label,
      book.labelNumber,
      book.publisher,
      book.temporaryLocation,
      book.isbn13,
      ...bookLocations(book),
      ...book.authors.map((author) => author.name),
      ...book.tags,
    ]
      .filter(Boolean)
      .join('\n'),
  )
}

/** Newest first; books without the value keep their place at the end. */
function byDateDesc(read: (book: ListedBook) => string | null | undefined) {
  return (a: ListedBook, b: ListedBook) => {
    const left = read(a) ?? ''
    const right = read(b) ?? ''
    if (!left || !right) return left ? -1 : right ? 1 : 0
    return left < right ? 1 : left > right ? -1 : 0
  }
}

/** The numeric volume, or NaN for `上`, `特装版`, or none. */
export function volumeOf(book: ListedBook) {
  const text = (book.volumeNumber ?? '').normalize('NFKC').trim()
  return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : Number.NaN
}

const status = (book: ListedBook): ReadingStatus =>
  book.readingStatus ?? 'unread'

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
function volumeOrder(book: ListedBook) {
  const number = volumeOf(book)
  if (!Number.isNaN(number)) return number
  const word = (book.volumeNumber ?? '').normalize('NFKC').trim()
  return volumeWords[word] ?? Number.NaN
}

/** A magazine issue's place among the issues: by year, month and week. */
function issueOrder(book: ListedBook) {
  const m = book.magazine
  return m
    ? m.year * 10000 + m.issue * 100 + (m.week ?? 0) * 10 + (m.extra ? 1 : 0)
    : undefined
}

function bySeries(a: ListedBook, b: ListedBook) {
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
  return (a: ListedBook, b: ListedBook) => {
    const rank = (book: ListedBook) => (status(book) === first ? 0 : 1)
    return rank(a) - rank(b) || bySeries(a, b)
  }
}

const compare: Record<BookSort, (a: ListedBook, b: ListedBook) => number> = {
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

/** How many filters (not values) are active, for the filter button. */
export function activeFilterCount(view: BookListView) {
  return [
    view.status?.length,
    view.genre?.length,
    view.location?.length || view.unplaced,
    view.series?.length,
    view.label?.length,
    view.publisher?.length,
    view.author?.length,
    view.condition?.length,
    view.price?.length,
    view.cover?.length,
    view.amazon?.length,
    view.ratingMin != null || view.ratingMax != null || view.unrated,
  ].filter(Boolean).length
}

export function filterBooks(books: ListedBook[], view: BookListView) {
  const words = fold(view.q ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const statuses = view.status?.length ? new Set(view.status) : null
  const genres = view.genre?.length ? new Set(view.genre) : null
  const series = view.series?.length ? new Set(view.series) : null
  const labels = view.label?.length ? new Set(view.label) : null
  const publishers = view.publisher?.length ? new Set(view.publisher) : null
  const authors = view.author?.length ? new Set(view.author) : null
  const places = view.location?.length ? new Set(view.location) : null
  const byPlace = places || view.unplaced
  const conditions = view.condition?.length ? new Set(view.condition) : null
  const prices = view.price?.length ? new Set(view.price) : null
  const covers = view.cover?.length ? new Set(view.cover) : null
  const amazonLinks = view.amazon?.length ? new Set(view.amazon) : null
  // Both are about one copy, so 新品 + 未入力 finds a new copy with no price,
  // not a book with a new copy and some other copy without one.
  const copyMatches = (copy: ListedBook['copies'][number]) =>
    (!conditions || conditions.has(copy.acquisitionCondition)) &&
    (!prices || prices.has(priceState(copy)))
  const ranged = view.ratingMin != null || view.ratingMax != null
  const byRating = ranged || view.unrated
  const ratingMatches = (rating: number | null | undefined) =>
    rating == null
      ? !!view.unrated
      : ranged &&
        rating >= (view.ratingMin ?? 1) &&
        rating <= (view.ratingMax ?? 5)
  return books.filter((book) => {
    if ((conditions || prices) && !book.copies.some(copyMatches)) return false
    if (byRating && !ratingMatches(book.rating)) return false
    if (covers && !covers.has(coverState(book))) return false
    if (
      amazonLinks &&
      !amazonLinks.has(amazonLinkState(book.isbn13, book.amazonProductUrl))
    )
      return false
    if (statuses && !statuses.has(status(book))) return false
    if (genres && !(book.genres ?? []).some((genre) => genres.has(genre)))
      return false
    if (series && !(book.seriesName && series.has(book.seriesName)))
      return false
    if (labels && !(book.label && labels.has(book.label))) return false
    if (publishers && !(book.publisher && publishers.has(book.publisher)))
      return false
    if (authors && !book.authors.some((author) => authors.has(author.name)))
      return false
    if (byPlace) {
      const kept = bookLocations(book)
      const placed = places && kept.some((name) => places.has(name))
      const unplaced = view.unplaced && kept.length === 0
      if (!placed && !unplaced) return false
    }
    if (words.length === 0) return true
    const text = searchText(book)
    return words.every((word) => text.includes(word))
  })
}

export function filterAndSortBooks(books: ListedBook[], view: BookListView) {
  // Array#sort is stable, so ties keep the server's order.
  return filterBooks(books, view).sort(compare[view.sort ?? defaultSort])
}

export function priceState(
  copy: Pick<ListedBook['copies'][number], 'purchasePrice' | 'priceStatus'>,
): PriceState {
  if (copy.priceStatus) return copy.priceStatus
  return copy.purchasePrice == null ? 'unpriced' : 'priced'
}

/** What was paid for books bought new: price × quantity of each new copy. */
export function newPurchaseTotal(books: ListedBook[]) {
  let total = 0
  let copies = 0
  let unpriced = 0
  let unknown = 0
  for (const book of books) {
    for (const copy of book.copies) {
      if (copy.acquisitionCondition !== 'new') continue
      copies += copy.quantity
      const state = priceState(copy)
      if (state === 'unpriced') unpriced += copy.quantity
      else if (state === 'unknown') unknown += copy.quantity
      else if (state === 'priced')
        total += (copy.purchasePrice ?? 0) * copy.quantity
    }
  }
  return { total, copies, unpriced, unknown }
}

/**
 * Books to choose from when deciding what to read next: 積読 and 読書中 only.
 * A run of consecutive volumes in a series counts once, represented by its
 * lowest volume, so a series with volumes 3–5 unread offers only volume 3.
 */
export function readingCandidates(books: ListedBook[]) {
  const pending = books.filter(
    (book) => status(book) === 'unread' || status(book) === 'reading',
  )
  const loose: ListedBook[] = []
  const bySeriesName = new Map<string, ListedBook[]>()
  for (const book of pending) {
    if (!book.seriesName || Number.isNaN(volumeOf(book))) {
      loose.push(book)
      continue
    }
    const list = bySeriesName.get(book.seriesName) ?? []
    list.push(book)
    bySeriesName.set(book.seriesName, list)
  }
  const representatives: ListedBook[] = []
  for (const list of bySeriesName.values()) {
    list.sort((a, b) => volumeOf(a) - volumeOf(b))
    let previous = Number.NaN
    for (const book of list) {
      const volume = volumeOf(book)
      // A new run starts unless this volume follows (or repeats) the last.
      if (!(volume === previous || volume === previous + 1))
        representatives.push(book)
      previous = volume
    }
  }
  return [...representatives, ...loose].sort(bySeries)
}

export function pickRandom<T>(items: T[], random: () => number = Math.random) {
  if (items.length === 0) return null
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))]
}

/** Up to `count` different items, in random order. */
export function pickSeveral<T>(
  items: T[],
  count: number,
  random: () => number = Math.random,
) {
  const pool = [...items]
  const picked: T[] = []
  while (picked.length < count && pool.length > 0) {
    const index = Math.min(pool.length - 1, Math.floor(random() * pool.length))
    picked.push(...pool.splice(index, 1))
  }
  return picked
}

/** Validates the list's URL search params, dropping unknown values. */
export function parseBookListView(
  search: Record<string, unknown>,
  options: { statuses: readonly string[]; genres: readonly string[] },
): BookListView {
  const text = (value: unknown) =>
    typeof value === 'string' && value.trim() ? value.slice(0, 200) : undefined
  // Arrays from the URL; a lone string is accepted for older links.
  const list = (value: unknown) => {
    const values = Array.isArray(value) ? value : [value]
    const kept = values
      .map(text)
      .filter((item): item is string => !!item)
      .slice(0, 200)
    return kept.length ? [...new Set(kept)] : undefined
  }
  const listOf = <T extends string>(
    value: unknown,
    allowed: readonly string[],
  ) => list(value)?.filter((item): item is T => allowed.includes(item))
  const nonEmpty = <T>(value: T[] | undefined) =>
    value && value.length ? value : undefined
  const sort =
    typeof search.sort === 'string' && search.sort in bookSorts
      ? (search.sort as BookSort)
      : undefined
  const flag = (value: unknown) =>
    value === true || value === 'true' || undefined
  const rating = (value: unknown) => {
    const number = typeof value === 'string' ? Number(value) : value
    return typeof number === 'number' && isValidRating(number)
      ? Math.round(number * 10) / 10
      : undefined
  }
  return {
    q: text(search.q),
    status: nonEmpty(listOf<ReadingStatus>(search.status, options.statuses)),
    genre: nonEmpty(listOf<BookGenre>(search.genre, options.genres)),
    location: list(search.location),
    unplaced:
      search.unplaced === true || search.unplaced === 'true' || undefined,
    series: list(search.series),
    label: list(search.label),
    publisher: list(search.publisher),
    author: list(search.author),
    condition: nonEmpty(
      listOf<AcquisitionCondition>(search.condition, acquisitionConditions),
    ),
    price: nonEmpty(listOf<PriceState>(search.price, Object.keys(priceStates))),
    cover: nonEmpty(listOf<CoverState>(search.cover, Object.keys(coverStates))),
    amazon: nonEmpty(
      listOf<AmazonLinkState>(search.amazon, Object.keys(amazonLinkStates)),
    ),
    ratingMin: rating(search.ratingMin),
    ratingMax: rating(search.ratingMax),
    unrated: flag(search.unrated),
    grouped: flag(search.grouped),
    sort: sort === defaultSort ? undefined : sort,
    layout: bookLayouts.includes(search.layout as BookLayout)
      ? (search.layout as BookLayout)
      : undefined,
  }
}

/**
 * The view of someone else's shelf: the filters and sorts about the owner's
 * copies (places, prices, covers, Amazon, 更新順) are dropped, as a shelf
 * has none of that, even when an old or edited URL carries them.
 */
export function sharedView(view: BookListView): BookListView {
  const {
    location: _location,
    unplaced: _unplaced,
    condition: _condition,
    price: _price,
    cover: _cover,
    amazon: _amazon,
    ...kept
  } = view
  return kept.sort === 'updated' ? { ...kept, sort: undefined } : kept
}

/** Scores of a set of books: one shared value, or the spread of several. */
export type RatingSummary =
  | { kind: 'same'; value: number; rated: number }
  | {
      kind: 'spread'
      min: number
      max: number
      average: number
      rated: number
    }

export function summarizeRatings(books: ListedBook[]): RatingSummary | null {
  const scores = books
    .map((book) => book.rating)
    .filter((rating): rating is number => rating != null)
  if (scores.length === 0) return null
  const min = Math.min(...scores)
  const max = Math.max(...scores)
  if (min === max) return { kind: 'same', value: min, rated: scores.length }
  const average =
    Math.round(
      (scores.reduce((sum, value) => sum + value, 0) / scores.length) * 10,
    ) / 10
  return { kind: 'spread', min, max, average, rated: scores.length }
}

/** A series shown as one entry: its lowest volume stands for all of them. */
export interface SeriesGroup {
  seriesName: string
  /** In series and volume order; the first is the representative. */
  books: ListedBook[]
  rating: RatingSummary | null
}

export type ListEntry =
  { kind: 'book'; book: ListedBook } | ({ kind: 'series' } & SeriesGroup)

/** The volume range, such as `1〜72巻`, or null without numeric volumes. */
export function volumeRange(books: ListedBook[]) {
  const volumes = books.map(volumeOf).filter((value) => !Number.isNaN(value))
  if (volumes.length === 0) return null
  const [low, high] = [Math.min(...volumes), Math.max(...volumes)]
  return low === high ? `${low}巻` : `${low}〜${high}巻`
}

/**
 * Collapses each series with two or more of the given books into one entry,
 * placed where its first book appears in the given order. Series listed in
 * `expanded` (chosen in the series filter) keep every volume.
 */
export function groupBySeries(
  books: ListedBook[],
  expanded: readonly string[] = [],
): ListEntry[] {
  const members = new Map<string, ListedBook[]>()
  for (const book of books) {
    if (!book.seriesName || expanded.includes(book.seriesName)) continue
    const list = members.get(book.seriesName) ?? []
    list.push(book)
    members.set(book.seriesName, list)
  }
  const entries: ListEntry[] = []
  const placed = new Set<string>()
  for (const book of books) {
    const list = book.seriesName ? members.get(book.seriesName) : undefined
    // Labels such as 角川文庫 are kept apart from series, so every series
    // is one work, numbered (1巻) or not (上・下・昇龍篇).
    if (!list || list.length < 2) {
      entries.push({ kind: 'book', book })
      continue
    }
    if (placed.has(book.seriesName!)) continue
    placed.add(book.seriesName!)
    const ordered = [...list].sort(bySeries)
    entries.push({
      kind: 'series',
      seriesName: book.seriesName!,
      books: ordered,
      rating: summarizeRatings(ordered),
    })
  }
  return entries
}

/** How many of the books have each reading status, such as `読了 70・積読 2`. */
export function statusCounts(books: ListedBook[]) {
  const counts = new Map<ReadingStatus, number>()
  for (const book of books)
    counts.set(status(book), (counts.get(status(book)) ?? 0) + 1)
  return counts
}

export type TableColumn =
  | 'title'
  | 'series'
  | 'label'
  | 'authors'
  | 'publisher'
  | 'published'
  | 'status'
  | 'genres'
  | 'rating'
  | 'location'
  | 'copies'
  | 'added'
  | 'updated'

const baseColumns: TableColumn[] = [
  'title',
  'series',
  'label',
  'authors',
  'publisher',
  'published',
  'status',
  'genres',
  'rating',
  'location',
  'copies',
]

/** The column each sort orders by, when it is not the title or series. */
const sortColumn: Partial<Record<BookSort, TableColumn>> = {
  unreadFirst: 'status',
  readingFirst: 'status',
  rating: 'rating',
  added: 'added',
  updated: 'updated',
  published: 'published',
}

/**
 * Table columns for a sort: the title always comes first, and the column the
 * sort orders by right after it, so on a narrow screen the score or date is
 * seen beside the title without scrolling sideways. 登録日 and 更新日 appear
 * only when sorting by them.
 */
export function tableColumns(sort: BookSort = defaultSort): TableColumn[] {
  const lead = sortColumn[sort]
  if (!lead) return baseColumns
  return [
    'title',
    lead,
    ...baseColumns.filter((column) => column !== 'title' && column !== lead),
  ]
}
