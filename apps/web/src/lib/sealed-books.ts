import { normalizeAmazonProductUrl } from '../../../shared/amazon-product-url'
import { catalogSuggestion } from '../../../shared/book-catalog'
import type { CatalogRecord } from '../../../shared/book-catalog'
import {
  bookGenres,
  canRate,
  isValidRating,
  readingStatuses,
} from '../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../shared/book-classification'
import {
  normalizeBookText,
  normalizeContributors,
  normalizeLabelNumber,
  normalizePublishedDate,
  normalizePublisher,
  normalizeTitleText,
} from '../../../shared/book-metadata'
import type { Contributor } from '../../../shared/book-metadata'
import { parsePriceCode } from '../../../shared/price-code'
import { parseMagazineCode } from '../../../shared/magazine-code'

// The library in encrypted storage (docs/e2ee-design.md stage 4). Each book
// is one item of the user's private audience, holding everything about it;
// series, tags and locations are names inside the books, and lists of them
// are built here. Requests take the shape of the books API that served the
// plaintext library (apps/api/src/books.ts), with the same rules, so the
// pages work on either.

export const BOOK_KIND = 1

/** Who sees a book: its owner only, or also the followers (4.9). */
export type Visibility = 'public' | 'private'
const visibilityOf = (value: unknown): Visibility | undefined =>
  value === 'public' || value === 'private' ? value : undefined

/** A persona ID, as the API makes them (UUID v4). */
const personaIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
/**
 * The accounts after the main one a book is shown on (A2), sorted and
 * without repeats; undefined when not a list of up to 4 persona IDs.
 */
export const shownToOf = (value: unknown): string[] | undefined =>
  Array.isArray(value) &&
  value.length <= 4 &&
  value.every((id) => typeof id === 'string' && personaIdPattern.test(id))
    ? [...new Set(value as string[])].sort()
    : undefined

/**
 * What makes a book a magazine issue (雑誌, see shared/magazine-code): it
 * has no ISBN; its 誌名 is the series name and its 号 the volume.
 */
export interface StoredMagazine {
  /** The 5-digit 雑誌コード. */
  code: string
  /** The 13 digits of its barcode, when it was read. */
  jan: string | null
  year: number
  /** The month (or number) of the issue. */
  issue: number
  /** The week of the month of a weekly magazine. */
  week: number | null
  /** 増刊・別冊. */
  extra: boolean
}

/** A magazine issue as sent, checked; undefined if anything is off. */
export function magazineOf(value: unknown): StoredMagazine | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const m = value as Record<string, unknown>
  const int = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
  const jan = m.jan === undefined || m.jan === null ? null : m.jan
  if (
    typeof m.code !== 'string' ||
    !/^\d{5}$/.test(m.code) ||
    !int(m.year, 1900, 2099) ||
    !int(m.issue, 0, 99) ||
    !(m.week === undefined || m.week === null || int(m.week, 1, 5)) ||
    !(m.extra === undefined || typeof m.extra === 'boolean')
  )
    return undefined
  const magazine: StoredMagazine = {
    code: m.code,
    jan: null,
    year: m.year as number,
    issue: m.issue as number,
    week: (m.week as number | null | undefined) ?? null,
    extra: m.extra ?? false,
  }
  // A barcode kept must be one, and say the same issue. An old one (no
  // tens digit of the year) gives only the year's last digit: the year can
  // be corrected within it.
  if (jan !== null) {
    const read = typeof jan === 'string' ? parseMagazineCode(jan) : null
    if (
      read?.jan !== jan ||
      read.code !== magazine.code ||
      read.issue !== magazine.issue ||
      read.week !== magazine.week ||
      read.extra !== magazine.extra ||
      (read.jan[3] === '0'
        ? read.year % 10 !== magazine.year % 10
        : read.year !== magazine.year)
    )
      return undefined
    magazine.jan = read.jan
  }
  return magazine
}

/** Whether two records are the same issue: the same 雑誌コード, year and 号. */
export function sameIssue(a: StoredMagazine, b: StoredMagazine) {
  return a.code === b.code && a.year === b.year && a.issue === b.issue
}

type Language = 'ja' | 'ko' | 'en' | 'other'
type Format = 'paper' | 'ebook' | 'audiobook'
type CopyStatus = 'owned' | 'loaned' | 'removed'
type Condition = 'unknown' | 'new' | 'used'
type MetadataSource = 'manual' | 'openbd' | 'ndl' | 'google_books'
type PriceStatus = 'none' | 'unknown'

/** One copy, as stored in its book. */
export interface StoredCopy {
  id: string
  format: Format
  quantity: number
  status: CopyStatus
  acquisitionCondition: Condition
  purchasePrice: number | null
  priceStatus: PriceStatus | null
  locationName: string | null
  acquiredDate: string | null
  notes: string | null
}

/** A book as stored (encrypted) in its item: version 1 of the format. */
export interface StoredBook {
  schema: 1
  isbn13: string | null
  priceCode: string | null
  cCode: string | null
  listPriceExTax: number | null
  seriesName: string | null
  volumeNumber: string | null
  label: string | null
  labelNumber: string | null
  language: Language
  tags: string[]
  edition: string | null
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  readingNote: string | null
  coverImageUrl: string | null
  /** The cover the user judged good; it counts only while it is the cover. */
  coverApprovedUrl: string | null
  metadataSource: MetadataSource
  metadataSourceId: string | null
  amazonUrl: string | null
  amazonProductUrl: string | null
  authors: Contributor[]
  copies: StoredCopy[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
  /** Kept while the book is 積読, but shown only once it is read. */
  ratingTenths: number | null
  temporaryLocation: string | null
  temporaryLocationAt: number | null
  /**
   * Whether followers see the book on the shelf (4.9). Books stored before
   * this existed have none, and are private.
   */
  visibility?: Visibility
  /**
   * The added accounts (personas after the main one) whose followers see
   * the book too (docs/accounts-design.md A2). None when left out.
   */
  shownTo?: string[]
  /** A magazine issue; books have none. */
  magazine?: StoredMagazine
  createdAt: number
  updatedAt: number
}

/** A book as the pages receive it (the books API's `bookSchema`). */
export interface BookView {
  id: string
  isbn13: string | null
  priceCode: string | null
  cCode: string | null
  listPriceExTax: number | null
  seriesId: string | null
  seriesName: string | null
  volumeNumber: string | null
  label: string | null
  labelNumber: string | null
  language: Language
  tags: string[]
  edition: string | null
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  readingNote: string | null
  coverImageUrl: string | null
  coverApproved: boolean
  metadataSource: MetadataSource
  metadataSourceId: string | null
  amazonUrl: string | null
  amazonProductUrl: string | null
  authors: Contributor[]
  copies: (Omit<StoredCopy, 'locationName'> & {
    locationId: string | null
    locationName: string | null
  })[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
  rating: number | null
  /** The score as stored, also while 積読 (when `rating` shows none). */
  keptRating?: number | null
  locationName: string | null
  temporaryLocation: string | null
  temporaryLocationAt: string | null
  visibility: Visibility
  /** The added accounts whose followers see it; `visibility` is the main's. */
  shownTo: string[]
  /** A magazine issue (雑誌); books have none. */
  magazine?: StoredMagazine
  createdAt: string
  updatedAt: string
}

/** The parts of the encrypted store the library uses. */
export interface LibraryStore {
  readAudience: (audienceId: string) => Promise<{
    items: {
      id: string
      kind: number
      version: bigint
      state: number
      json: string
    }[]
    problems: { missing: string[]; mismatched: string[]; unlisted: string[] }
    latestIndex?: { epoch: string; version: string }
  }>
  writeItems: (
    audienceId: string,
    writes: {
      kind: 1
      id?: string
      json?: string
      expectedVersion?: bigint
    }[],
  ) => Promise<string[]>
}

export type LibraryResponse = { status: number; json?: unknown }

/** What the server altered or held back (8.5): the library refuses to go on. */
export class LibraryTampered extends Error {}

/** `id` is the series name: series exist only as names in the books. */
const seriesIdOf = (name: string | null) => name

export function normalizeIsbn(value?: string | null) {
  if (!value) return null
  const normalized = value.replace(/[-\s]/g, '').toUpperCase()
  if (!/^\d{13}$/.test(normalized)) return null
  const expected = Number(normalized[12])
  const sum = normalized
    .slice(0, 12)
    .split('')
    .reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
      0,
    )
  return (10 - (sum % 10)) % 10 === expected ? normalized : null
}

/** As the API: only a `192` price code gives the price before tax. */
function priceFields(value?: string | null) {
  const parsed = parsePriceCode(value)
  if (!parsed) return null
  return {
    priceCode: parsed.priceCode,
    cCode: parsed.cCode,
    listPriceExTax: parsed.priceExcludesTax ? parsed.price : null,
  }
}

const toTenths = (rating: number | null) =>
  rating === null ? null : Math.round(rating * 10)
const normalizeGenres = (genres: readonly string[]) =>
  bookGenres.filter((genre) => genres.includes(genre))
const isoOf = (ms: number) => new Date(ms).toISOString()

export function viewOf(id: string, book: StoredBook): BookView {
  return {
    id,
    isbn13: book.isbn13,
    priceCode: book.priceCode,
    cCode: book.cCode,
    listPriceExTax: book.listPriceExTax,
    seriesId: seriesIdOf(book.seriesName),
    seriesName: book.seriesName,
    volumeNumber: book.volumeNumber,
    label: book.label,
    labelNumber: book.labelNumber,
    temporaryLocation: book.temporaryLocation,
    temporaryLocationAt:
      book.temporaryLocationAt === null
        ? null
        : isoOf(book.temporaryLocationAt),
    visibility: book.visibility ?? 'private',
    shownTo: book.shownTo ?? [],
    language: book.language,
    tags: [...book.tags].sort(),
    edition: book.edition,
    title: book.title,
    subtitle: book.subtitle,
    publisher: book.publisher,
    publishedDate: book.publishedDate,
    description: book.description,
    readingNote: book.readingNote,
    coverImageUrl: book.coverImageUrl,
    coverApproved:
      !!book.coverImageUrl && book.coverApprovedUrl === book.coverImageUrl,
    metadataSource: book.metadataSource,
    metadataSourceId: book.metadataSourceId,
    amazonUrl: book.amazonUrl,
    amazonProductUrl: book.amazonProductUrl,
    authors: book.authors.map((a) => ({ name: a.name, role: a.role })),
    copies: book.copies.map((copy) => ({
      ...copy,
      locationId: copy.locationName,
    })),
    readingStatus: book.readingStatus,
    genres: book.genres,
    // A 積読 book keeps its stored score but shows none until it is read.
    rating:
      canRate(book.readingStatus) && book.ratingTenths !== null
        ? book.ratingTenths / 10
        : null,
    keptRating: book.ratingTenths === null ? null : book.ratingTenths / 10,
    locationName: book.copies.map((c) => c.locationName).find(Boolean) ?? null,
    ...(book.magazine ? { magazine: { ...book.magazine } } : {}),
    createdAt: isoOf(book.createdAt),
    updatedAt: isoOf(book.updatedAt),
  }
}

/** A book from the plaintext books API, as it is stored once encrypted. */
export function storedFromView(view: BookView): StoredBook {
  return {
    schema: 1,
    isbn13: view.isbn13,
    priceCode: view.priceCode,
    cCode: view.cCode,
    listPriceExTax: view.listPriceExTax,
    seriesName: view.seriesName,
    volumeNumber: view.volumeNumber,
    label: view.label,
    labelNumber: view.labelNumber,
    language: view.language,
    tags: [...view.tags].sort(),
    edition: view.edition,
    title: view.title,
    subtitle: view.subtitle,
    publisher: view.publisher,
    publishedDate: view.publishedDate,
    description: view.description,
    readingNote: view.readingNote,
    coverImageUrl: view.coverImageUrl,
    coverApprovedUrl: view.coverApproved ? view.coverImageUrl : null,
    metadataSource: view.metadataSource,
    metadataSourceId: view.metadataSourceId,
    amazonUrl: view.amazonUrl,
    amazonProductUrl: view.amazonProductUrl,
    authors: view.authors.map((a) => ({ name: a.name, role: a.role ?? null })),
    copies: view.copies.map((copy) => ({
      id: copy.id,
      format: copy.format,
      quantity: copy.quantity,
      status: copy.status,
      acquisitionCondition: copy.acquisitionCondition,
      purchasePrice: copy.purchasePrice,
      priceStatus: copy.priceStatus,
      locationName: copy.locationName,
      acquiredDate: copy.acquiredDate,
      notes: copy.notes,
    })),
    readingStatus: view.readingStatus,
    genres: [...view.genres],
    // The stored score, which `rating` hides while the book is 積読.
    ratingTenths: toTenths(
      view.keptRating === undefined ? view.rating : view.keptRating,
    ),
    temporaryLocation: view.temporaryLocation,
    temporaryLocationAt:
      view.temporaryLocationAt === null
        ? null
        : Date.parse(view.temporaryLocationAt),
    // Books from the plaintext API have none: they start private.
    visibility: (view as Partial<BookView>).visibility ?? 'private',
    // Left out when empty, so books stored before it compare the same.
    ...((view as Partial<BookView>).shownTo?.length
      ? { shownTo: (view as Partial<BookView>).shownTo }
      : {}),
    createdAt: Date.parse(view.createdAt),
    updatedAt: Date.parse(view.updatedAt),
  }
}

/** Whether two views hold the same stored book (the move's check). */
export function sameBook(a: BookView, b: BookView) {
  return (
    a.id === b.id &&
    JSON.stringify(storedFromView(a)) === JSON.stringify(storedFromView(b))
  )
}

/** Reads a stored book, refusing a format this version does not know. */
export function parseStored(json: string): StoredBook {
  const value = JSON.parse(json) as Partial<StoredBook>
  if (value.schema !== 1 || typeof value.title !== 'string')
    throw new Error('unknown book format')
  return value as StoredBook
}

const answer = (status: number, json?: unknown): LibraryResponse => ({
  status,
  json,
})
const fail = (status: number, error: string, extra?: object) =>
  answer(status, { error, ...extra })

type Entry = { version: bigint; book: StoredBook }
type Change = { id: string; expectedVersion: bigint; book?: StoredBook }

class Refusal extends Error {
  constructor(readonly response: LibraryResponse) {
    super('refused')
  }
}
const refuse = (status: number, error: string, extra?: object): never => {
  throw new Refusal(fail(status, error, extra))
}

type Body = Record<string, unknown>

const str = (body: Body, key: string) => {
  const value = body[key]
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') return refuse(400, 'Invalid request')
  return value.trim()
}
const has = (body: Body, key: string) => body[key] !== undefined

function ratingOf(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return value
  if (typeof value !== 'number' || !isValidRating(value))
    return refuse(400, 'Invalid request')
  return value
}

function statusOf(value: unknown): ReadingStatus | undefined {
  if (value === undefined) return undefined
  if (!(readingStatuses as readonly unknown[]).includes(value))
    return refuse(400, 'Invalid request')
  return value as ReadingStatus
}

/** What a copy cost, as sent (see the API's `purchasePriceSchema`). */
function priceOf(value: unknown): {
  purchasePrice: number | null
  priceStatus: PriceStatus | null
} {
  if (value === null) return { purchasePrice: null, priceStatus: null }
  if (value === 'none' || value === 'unknown')
    return { purchasePrice: null, priceStatus: value }
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 100_000_000
  )
    return { purchasePrice: value, priceStatus: null }
  return refuse(400, 'Invalid request')
}

function tagsOf(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 30)
    return refuse(400, 'Invalid request')
  return [
    ...new Set(
      value
        .map((tag) => (typeof tag === 'string' ? normalizeBookText(tag) : null))
        .filter((tag): tag is string => !!tag),
    ),
  ]
}

function authorsOf(value: unknown) {
  if (!Array.isArray(value)) return refuse(400, 'Invalid request')
  return normalizeContributors(
    value.map((a: { name?: unknown; role?: unknown } | null) => ({
      name: typeof a?.name === 'string' ? a.name : '',
      role: typeof a?.role === 'string' ? a.role : null,
    })),
  )
}

/** A list price as sent: whole yen, or none. */
function listPriceOf(value: unknown): number | null {
  if (value === undefined || value === null) return null
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 100_000_000
  )
    return value
  return refuse(400, 'Invalid request')
}

const urlOf = (value: unknown, normalize?: (url: string) => string) => {
  if (value === undefined || value === null) return value
  if (typeof value !== 'string' || !URL.canParse(value))
    return refuse(400, 'Invalid request')
  return normalize ? normalize(value) : value
}

export interface SealedBooksDeps {
  store: LibraryStore
  audienceId: string
  /** The catalog record of an ISBN (the API's `/books/catalog`). */
  catalog: (isbn13: string) => Promise<CatalogRecord | null>
  now?: () => number
  newId?: () => string
  /** Who sees a new book when the request does not say (private if unset). */
  defaultVisibility?: () => Visibility
}

export function createSealedBooks(deps: SealedBooksDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  let books = new Map<string, Entry>()
  /** The library's index as last read (see `readAt`). */
  let latestIndex: { epoch: string; version: string } | undefined
  /** Items that are tombstones: their IDs are never used again. */
  let deleted = new Set<string>()
  let loaded: Promise<void> | undefined

  async function reload() {
    const content = await deps.store.readAudience(deps.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new LibraryTampered(
        'the stored library does not match its signed index',
      )
    const next = new Map<string, Entry>()
    const gone = new Set<string>()
    for (const item of content.items) {
      if (item.kind !== BOOK_KIND) continue
      if (item.state !== 1) {
        gone.add(item.id)
        continue
      }
      next.set(item.id, { version: item.version, book: parseStored(item.json) })
    }
    books = next
    deleted = gone
    latestIndex = content.latestIndex
  }

  function ensureLoaded() {
    loaded ??= reload().catch((cause: unknown) => {
      loaded = undefined
      throw cause
    })
    return loaded
  }

  /** Runs `plan` on the current books and writes what it returns; on a
   * conflict (another tab or device wrote), reads again and plans again. */
  async function change<T>(
    plan: () => { changes: Change[]; result: () => T },
  ): Promise<T> {
    await ensureLoaded()
    for (let attempt = 1; ; attempt++) {
      const { changes, result } = plan()
      if (changes.length === 0) return result()
      try {
        await deps.store.writeItems(
          deps.audienceId,
          changes.map((c) => ({
            kind: BOOK_KIND,
            id: c.id,
            json: c.book && JSON.stringify(c.book),
            expectedVersion: c.expectedVersion,
          })),
        )
      } catch (cause) {
        // Groups written before a conflict stay written: read them back.
        loaded = undefined
        const conflict = (cause as { status?: number }).status === 409
        await ensureLoaded()
        if (conflict && attempt < 3) continue
        throw cause
      }
      for (const c of changes) {
        if (c.book)
          books.set(c.id, { version: c.expectedVersion + 1n, book: c.book })
        else {
          books.delete(c.id)
          deleted.add(c.id)
        }
      }
      return result()
    }
  }

  const live = () => [...books.entries()]
  const byUpdated = (a: [string, Entry], b: [string, Entry]) =>
    b[1].book.updatedAt - a[1].book.updatedAt || (a[0] < b[0] ? -1 : 1)

  function list() {
    return live()
      .sort(byUpdated)
      .map(([id, entry]) => viewOf(id, entry.book))
  }

  /** Names used in the books, most recently updated book first. */
  function namesBy(pick: (book: StoredBook) => (string | null)[]) {
    const latest = new Map<string, number>()
    for (const [, { book }] of live())
      for (const name of pick(book))
        if (name && (latest.get(name) ?? -1) < book.updatedAt)
          latest.set(name, book.updatedAt)
    return [...latest.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([name]) => name)
  }

  /**
   * Contributors of the highest numbered volume of the series that has any,
   * so a new volume can reuse roles such as 原作 and 漫画.
   */
  function seriesAuthors(seriesName?: string | null) {
    const name = normalizeBookText(seriesName)
    if (!name) return []
    const volume = (book: StoredBook) =>
      /^[0-9]/.test(book.volumeNumber ?? '')
        ? parseInt(book.volumeNumber as string, 10)
        : null
    const latest = live()
      .map(([, e]) => e.book)
      .filter((b) => b.seriesName === name && b.authors.length > 0)
      .sort(
        (a, b) =>
          (volume(b) ?? -Infinity) - (volume(a) ?? -Infinity) ||
          (b.publishedDate ?? '').localeCompare(a.publishedDate ?? '') ||
          b.createdAt - a.createdAt,
      )
      .at(0)
    return latest?.authors.map((a) => ({ name: a.name, role: a.role })) ?? []
  }

  /** The score most read volumes of the series share (in tenths). */
  function seriesRatingTenths(seriesName: string, exclude = '') {
    const counts = new Map<number, { count: number; latest: number }>()
    for (const [id, { book }] of live()) {
      if (
        id === exclude ||
        book.seriesName !== seriesName ||
        book.ratingTenths === null ||
        book.readingStatus === 'unread'
      )
        continue
      const seen = counts.get(book.ratingTenths) ?? { count: 0, latest: 0 }
      counts.set(book.ratingTenths, {
        count: seen.count + 1,
        latest: Math.max(seen.latest, book.updatedAt),
      })
    }
    return (
      [...counts.entries()].sort(
        (a, b) => b[1].count - a[1].count || b[1].latest - a[1].latest,
      )[0]?.[0] ?? null
    )
  }

  function duplicateIsbn(isbn13: string, except?: string) {
    return live().some(([id, e]) => id !== except && e.book.isbn13 === isbn13)
  }

  // One record per issue, read from a barcode or typed in.
  function duplicateIssue(magazine: StoredMagazine, except?: string) {
    return live().some(
      ([id, e]) =>
        id !== except &&
        !!e.book.magazine &&
        sameIssue(e.book.magazine, magazine),
    )
  }

  function create(body: Body) {
    return change(() => {
      // A magazine issue has its 雑誌コード in place of an ISBN.
      const magazine = has(body, 'magazine')
        ? (magazineOf(body.magazine) ?? refuse(400, 'Invalid magazine'))
        : undefined
      const isbn13 = magazine ? null : normalizeIsbn(str(body, 'isbn'))
      if (!magazine && !isbn13) return refuse(400, 'Invalid ISBN-13')
      const title = normalizeTitleText(str(body, 'title'))
      if (!title) return refuse(400, 'Title is required')
      const priceCode = magazine ? null : str(body, 'priceCode')
      const price = priceFields(priceCode)
      if (priceCode && !price)
        return refuse(400, 'Invalid Japanese book price code')
      // A magazine's price before tax is sent as it is (its add-on).
      const magazinePrice = magazine
        ? listPriceOf(body.listPriceExTax)
        : undefined
      if (isbn13 && duplicateIsbn(isbn13))
        return refuse(409, 'ISBN already registered')
      if (magazine && duplicateIssue(magazine))
        return refuse(409, 'Issue already registered')
      const readingStatus = statusOf(body.readingStatus) ?? 'unread'
      const rating = ratingOf(body.rating)
      if (rating != null && !canRate(readingStatus))
        return refuse(400, 'Unread books cannot be rated')
      const genres = normalizeGenres(
        Array.isArray(body.genres) ? (body.genres as string[]) : [],
      )
      const seriesName = normalizeBookText(str(body, 'seriesName'))
      // Manga are rated as a whole series, so a new volume that is already
      // read starts with the rating the series has.
      const ratingTenths =
        rating !== undefined
          ? toTenths(rating)
          : genres.includes('manga') && seriesName && canRate(readingStatus)
            ? seriesRatingTenths(seriesName)
            : null
      const locationName = normalizeBookText(str(body, 'locationName'))
      const copiesInput = Array.isArray(body.copies)
        ? (body.copies as Body[])
        : [{}]
      const at = now()
      const metadataSource = (str(body, 'metadataSource') ??
        'manual') as MetadataSource
      const book: StoredBook = {
        schema: 1,
        isbn13,
        priceCode: price?.priceCode ?? null,
        cCode: price?.cCode ?? null,
        listPriceExTax: magazine
          ? (magazinePrice ?? null)
          : (price?.listPriceExTax ?? null),
        seriesName,
        volumeNumber: normalizeBookText(str(body, 'volumeNumber')),
        label: normalizeBookText(str(body, 'label')),
        labelNumber: normalizeLabelNumber(str(body, 'labelNumber')),
        language: (str(body, 'language') ?? 'ja') as Language,
        tags: has(body, 'tags') ? tagsOf(body.tags) : [],
        edition: normalizeBookText(str(body, 'edition')),
        title,
        subtitle: normalizeTitleText(str(body, 'subtitle')),
        publisher: normalizePublisher(str(body, 'publisher')),
        publishedDate: normalizePublishedDate(str(body, 'publishedDate')),
        description: str(body, 'description') || null,
        readingNote: null,
        coverImageUrl: urlOf(body.coverImageUrl) ?? null,
        coverApprovedUrl: null,
        metadataSource,
        metadataSourceId: str(body, 'metadataSourceId') ?? null,
        amazonUrl: urlOf(body.amazonUrl) ?? null,
        amazonProductUrl:
          urlOf(body.amazonProductUrl, normalizeAmazonProductUrl) ?? null,
        authors: has(body, 'authors') ? authorsOf(body.authors) : [],
        copies: copiesInput.map((copy) => {
          const condition = (copy.acquisitionCondition ?? 'new') as Condition
          // A new copy sent without a price costs what the price code
          // (a magazine's add-on) says; an explicit null stays 未入力.
          const paid =
            copy.purchasePrice === undefined
              ? {
                  purchasePrice:
                    condition === 'new'
                      ? magazine
                        ? (magazinePrice ?? null)
                        : (parsePriceCode(priceCode)?.price ?? null)
                      : null,
                  priceStatus: null,
                }
              : priceOf(copy.purchasePrice)
          return {
            id: newId(),
            format: (copy.format ?? 'paper') as Format,
            quantity: typeof copy.quantity === 'number' ? copy.quantity : 1,
            status: (copy.status ?? 'owned') as CopyStatus,
            acquisitionCondition: condition,
            ...paid,
            locationName,
            acquiredDate: (copy.acquiredDate as string | undefined) ?? null,
            notes: (copy.notes as string | undefined) ?? null,
          }
        }),
        readingStatus,
        genres,
        ratingTenths,
        temporaryLocation: null,
        temporaryLocationAt: null,
        visibility:
          visibilityOf(body.visibility) ??
          deps.defaultVisibility?.() ??
          'private',
        ...(magazine ? { magazine } : {}),
        createdAt: at,
        updatedAt: at,
      }
      const id = newId()
      return {
        changes: [{ id, expectedVersion: 0n, book }],
        result: () => answer(201, viewOf(id, book)),
      }
    })
  }

  function current(id: string): Entry {
    const entry = books.get(id)
    if (!entry) return refuse(404, 'Not found')
    return entry
  }

  function update(id: string, body: Body) {
    return change(() => {
      const entry = current(id)
      const existing = entry.book
      const book: StoredBook = {
        ...existing,
        tags: [...existing.tags],
        copies: existing.copies.map((c) => ({ ...c })),
      }
      const at = now()
      book.updatedAt = at
      const nextStatus = statusOf(body.readingStatus) ?? existing.readingStatus
      const rating = ratingOf(body.rating)
      if (rating != null && !canRate(nextStatus))
        return refuse(400, 'Unread books cannot be rated')
      if (has(body, 'title')) {
        const title = normalizeTitleText(str(body, 'title'))
        if (!title) return refuse(400, 'Title is required')
        book.title = title
      }
      if (body.isbn !== undefined) {
        const isbn = str(body, 'isbn')
        const isbn13 = isbn === null ? null : normalizeIsbn(isbn)
        if (isbn !== null && !isbn13) return refuse(400, 'Invalid ISBN-13')
        // A magazine has its 雑誌コード, never an ISBN.
        if (isbn13 && existing.magazine) return refuse(400, 'Invalid request')
        if (isbn13 && duplicateIsbn(isbn13, id))
          return refuse(409, 'ISBN already registered')
        book.isbn13 = isbn13
      }
      let newCopyPrice: { price: number | null; previous: number | null } = {
        price: null,
        previous: null,
      }
      // A magazine has no price code: its price before tax is its own field.
      if (existing.magazine && str(body, 'priceCode'))
        return refuse(400, 'Invalid request')
      if (has(body, 'priceCode') && !existing.magazine) {
        const priceCode = str(body, 'priceCode')
        const price = priceFields(priceCode)
        if (priceCode && !price)
          return refuse(400, 'Invalid Japanese book price code')
        book.priceCode = price?.priceCode ?? null
        book.cCode = price?.cCode ?? null
        book.listPriceExTax = price?.listPriceExTax ?? null
        newCopyPrice = {
          price: parsePriceCode(priceCode)?.price ?? null,
          previous: parsePriceCode(existing.priceCode)?.price ?? null,
        }
      }
      if (has(body, 'temporaryLocation')) {
        const place = normalizeBookText(str(body, 'temporaryLocation'))
        book.temporaryLocation = place
        book.temporaryLocationAt = place ? at : null
      }
      if (has(body, 'visibility')) {
        const visibility = visibilityOf(body.visibility)
        if (!visibility) return refuse(400, 'Invalid visibility')
        book.visibility = visibility
      }
      if (has(body, 'shownTo')) {
        const shownTo = shownToOf(body.shownTo)
        if (!shownTo) return refuse(400, 'Invalid shownTo')
        if (shownTo.length) book.shownTo = shownTo
        else delete book.shownTo
      }
      // An issue's 号 can be corrected (an old code only gave the year's
      // last digit); a book does not become a magazine, nor the reverse.
      if (has(body, 'magazine')) {
        const magazine = magazineOf(body.magazine)
        if (!magazine || !existing.magazine)
          return refuse(400, 'Invalid magazine')
        if (duplicateIssue(magazine, id))
          return refuse(409, 'Issue already registered')
        book.magazine = magazine
      }
      if (existing.magazine && has(body, 'listPriceExTax'))
        book.listPriceExTax = listPriceOf(body.listPriceExTax)
      if (has(body, 'seriesName'))
        book.seriesName = normalizeBookText(str(body, 'seriesName'))
      if (has(body, 'volumeNumber'))
        book.volumeNumber = normalizeBookText(str(body, 'volumeNumber'))
      if (has(body, 'label')) book.label = normalizeBookText(str(body, 'label'))
      if (has(body, 'labelNumber'))
        book.labelNumber = normalizeLabelNumber(str(body, 'labelNumber'))
      if (has(body, 'language')) book.language = body.language as Language
      if (has(body, 'edition'))
        book.edition = normalizeBookText(str(body, 'edition'))
      if (has(body, 'subtitle'))
        book.subtitle = normalizeTitleText(str(body, 'subtitle'))
      if (has(body, 'publisher'))
        book.publisher = normalizePublisher(str(body, 'publisher'))
      if (has(body, 'publishedDate'))
        book.publishedDate = normalizePublishedDate(str(body, 'publishedDate'))
      if (has(body, 'description'))
        book.description = (body.description as string | null) ?? null
      if (has(body, 'readingNote')) {
        const note = body.readingNote as string | null
        const next = note?.trim() ? note : null
        if (has(body, 'readingNoteBase')) {
          // Saved only over the note it was written on: another tab or
          // device may have saved a newer one.
          const baseNote = body.readingNoteBase as string | null
          const base = baseNote?.trim() ? baseNote : null
          if (existing.readingNote !== base)
            return refuse(409, 'The reading note was changed elsewhere', {
              readingNote: existing.readingNote,
            })
        }
        book.readingNote = next
      }
      if (has(body, 'coverImageUrl')) {
        book.coverImageUrl = urlOf(body.coverImageUrl) ?? null
        // A new cover is judged afresh, even if it later goes back.
        if (
          body.coverApproved === undefined &&
          book.coverImageUrl !== existing.coverImageUrl
        )
          book.coverApprovedUrl = null
      }
      if (body.coverApproved !== undefined)
        book.coverApprovedUrl = body.coverApproved ? book.coverImageUrl : null
      if (has(body, 'metadataSource'))
        book.metadataSource = body.metadataSource as MetadataSource
      if (has(body, 'metadataSourceId'))
        book.metadataSourceId = str(body, 'metadataSourceId') ?? null
      if (has(body, 'amazonUrl')) book.amazonUrl = urlOf(body.amazonUrl) ?? null
      if (has(body, 'amazonProductUrl'))
        book.amazonProductUrl =
          urlOf(body.amazonProductUrl, normalizeAmazonProductUrl) ?? null
      book.readingStatus = nextStatus
      if (Array.isArray(body.genres))
        book.genres = normalizeGenres(body.genres as string[])
      if (rating !== undefined) {
        book.ratingTenths = toTenths(rating)
      } else if (
        !canRate(existing.readingStatus) &&
        canRate(nextStatus) &&
        existing.ratingTenths === null &&
        book.genres.includes('manga') &&
        existing.seriesName &&
        !has(body, 'seriesName')
      ) {
        // A manga volume that has just been read takes the series' rating.
        book.ratingTenths = seriesRatingTenths(existing.seriesName, id)
      }
      if (newCopyPrice.price !== null) {
        // Only copies bought new whose price is empty or still the old
        // code's price; a price typed by hand stays.
        for (const copy of book.copies)
          if (
            copy.acquisitionCondition === 'new' &&
            copy.priceStatus === null &&
            (copy.purchasePrice === null ||
              copy.purchasePrice === newCopyPrice.previous)
          )
            copy.purchasePrice = newCopyPrice.price
      }
      if (body.purchasePrice !== undefined) {
        const paid = priceOf(body.purchasePrice)
        for (const copy of book.copies) Object.assign(copy, paid)
      }
      if (has(body, 'locationName')) {
        const place = normalizeBookText(str(body, 'locationName'))
        for (const copy of book.copies) copy.locationName = place
      }
      if (has(body, 'authors')) book.authors = authorsOf(body.authors)
      if (has(body, 'tags')) book.tags = tagsOf(body.tags)
      return {
        changes: [{ id, expectedVersion: entry.version, book }],
        result: () => answer(200, viewOf(id, book)),
      }
    })
  }

  function bulk(body: Body) {
    return change(() => {
      const ids = body.ids
      const changes = (body.changes ?? {}) as Body
      if (
        !Array.isArray(ids) ||
        ids.length === 0 ||
        ids.length > 1000 ||
        Object.keys(changes).length === 0
      )
        return refuse(400, 'Invalid request')
      const at = now()
      const tagsToAdd = has(changes, 'addTags')
        ? tagsOf(changes.addTags)
        : undefined
      const removeTags = has(changes, 'removeTags')
        ? new Set(tagsOf(changes.removeTags))
        : undefined
      const genres = Array.isArray(changes.genres)
        ? normalizeGenres(changes.genres as string[])
        : undefined
      if (has(changes, 'genres') && !genres)
        return refuse(400, 'Invalid request')
      const language = has(changes, 'language')
        ? (['ja', 'ko', 'en', 'other'] as const).find(
            (value) => value === changes.language,
          )
        : undefined
      if (has(changes, 'language') && !language)
        return refuse(400, 'Invalid request')
      const readingStatus = statusOf(changes.readingStatus)
      const visibility = visibilityOf(changes.visibility)
      if (has(changes, 'visibility') && !visibility)
        return refuse(400, 'Invalid visibility')
      const paid =
        changes.purchasePrice === undefined
          ? undefined
          : priceOf(changes.purchasePrice)
      const planned: Change[] = []
      for (const id of new Set(ids as string[])) {
        const entry = books.get(id)
        if (!entry) continue
        const book: StoredBook = {
          ...entry.book,
          copies: entry.book.copies.map((c) => ({ ...c })),
          updatedAt: at,
        }
        if (has(changes, 'temporaryLocation')) {
          const place = normalizeBookText(str(changes, 'temporaryLocation'))
          book.temporaryLocation = place
          book.temporaryLocationAt = place ? at : null
        }
        if (visibility) book.visibility = visibility
        if (has(changes, 'publisher'))
          book.publisher = normalizePublisher(str(changes, 'publisher'))
        if (has(changes, 'label'))
          book.label = normalizeBookText(str(changes, 'label'))
        if (has(changes, 'seriesName'))
          book.seriesName = normalizeBookText(str(changes, 'seriesName'))
        if (readingStatus) book.readingStatus = readingStatus
        if (changes.coverApproved !== undefined)
          book.coverApprovedUrl = changes.coverApproved
            ? book.coverImageUrl
            : null
        if (has(changes, 'locationName')) {
          const place = normalizeBookText(str(changes, 'locationName'))
          for (const copy of book.copies) copy.locationName = place
        }
        if (paid) for (const copy of book.copies) Object.assign(copy, paid)
        if (tagsToAdd) book.tags = [...new Set([...book.tags, ...tagsToAdd])]
        if (removeTags) book.tags = book.tags.filter((t) => !removeTags.has(t))
        if (genres) book.genres = genres
        if (language) book.language = language
        planned.push({ id, expectedVersion: entry.version, book })
      }
      return {
        changes: planned,
        result: () => answer(200, { updated: planned.length }),
      }
    })
  }

  function addTags(id: string, body: Body) {
    return change(() => {
      const entry = current(id)
      const tags = tagsOf(body.tags)
      if (tags.length === 0) return refuse(400, 'Invalid request')
      // Unlike PATCH, nothing is removed: a stale page cannot drop tags.
      const book: StoredBook = {
        ...entry.book,
        tags: [...new Set([...entry.book.tags, ...tags])],
        updatedAt: now(),
      }
      return {
        changes: [{ id, expectedVersion: entry.version, book }],
        result: () => answer(200, viewOf(id, book)),
      }
    })
  }

  function remove(id: string) {
    return change(() => {
      const entry = current(id)
      return {
        changes: [{ id, expectedVersion: entry.version }],
        result: () => answer(204),
      }
    })
  }

  function rateSeries(seriesId: string, body: Body) {
    return change(() => {
      const rating = ratingOf(body.rating)
      if (rating === undefined) return refuse(400, 'Invalid request')
      const members = live().filter(([, e]) => e.book.seriesName === seriesId)
      if (members.length === 0) return refuse(404, 'Not found')
      const at = now()
      let updated = 0
      const planned: Change[] = []
      for (const [id, entry] of members) {
        const book = entry.book
        if (book.readingStatus !== 'unread') {
          updated++
          planned.push({
            id,
            expectedVersion: entry.version,
            book: { ...book, ratingTenths: toTenths(rating), updatedAt: at },
          })
        } else if (book.ratingTenths !== null) {
          // 積読 volumes drop any score they kept, so they take the
          // series' new one when they are read.
          planned.push({
            id,
            expectedVersion: entry.version,
            book: { ...book, ratingTenths: null },
          })
        }
      }
      return { changes: planned, result: () => answer(200, { updated }) }
    })
  }

  async function lookup(params: URLSearchParams) {
    const isbn13 = normalizeIsbn(params.get('isbn'))
    if (!isbn13) return fail(400, 'Invalid ISBN-13')
    const [record] = await Promise.all([deps.catalog(isbn13), ensureLoaded()])
    if (!record) return fail(404, 'Book metadata not found')
    return answer(
      200,
      catalogSuggestion(record, {
        priceCode: params.get('priceCode'),
        existingSeries: namesBy((book) => [book.seriesName]).slice(0, 200),
        seriesAuthors,
      }),
    )
  }

  /**
   * Answers one request of the books API (`path` below `/api/v1/books`,
   * with its query string) from the encrypted library.
   */
  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<LibraryResponse> {
    const url = new URL(path || '/', 'https://library.invalid')
    const parts = url.pathname
      .split('/')
      .filter(Boolean)
      .map(decodeURIComponent)
    const input = (body ?? {}) as Body
    try {
      if (method === 'GET') {
        if (parts.length === 0) {
          await reload()
          return answer(200, list())
        }
        if (parts[0] === 'lookup' && parts.length === 1)
          return await lookup(url.searchParams)
        await ensureLoaded()
        if (parts[0] === 'series' && parts.length === 1)
          return answer(
            200,
            namesBy((book) => [book.seriesName]).map((name) => ({
              id: seriesIdOf(name),
              name,
            })),
          )
        if (parts[0] === 'series' && parts[1] === 'authors')
          return answer(200, seriesAuthors(url.searchParams.get('name')))
        if (parts[0] === 'tags' && parts.length === 1)
          return answer(
            200,
            namesBy((book) => book.tags),
          )
        if (parts[0] === 'authors' && parts.length === 1)
          return answer(
            200,
            namesBy((book) => book.authors.map((a) => a.name)),
          )
        if (parts[0] === 'locations' && parts.length === 1)
          return answer(
            200,
            namesBy((book) => book.copies.map((c) => c.locationName)),
          )
        if (parts.length === 1) {
          const entry = books.get(parts[0])
          return entry
            ? answer(200, viewOf(parts[0], entry.book))
            : fail(404, 'Not found')
        }
      }
      if (method === 'POST' && parts.length === 0) return await create(input)
      if (method === 'POST' && parts[0] === 'bulk' && parts.length === 1)
        return await bulk(input)
      if (method === 'POST' && parts.length === 2 && parts[1] === 'tags')
        return await addTags(parts[0], input)
      if (method === 'PATCH' && parts.length === 1)
        return await update(parts[0], input)
      if (method === 'DELETE' && parts.length === 1)
        return await remove(parts[0])
      if (
        method === 'PUT' &&
        parts[0] === 'series' &&
        parts.length === 3 &&
        parts[2] === 'rating'
      )
        return await rateSeries(parts[1], input)
      return fail(404, 'Not found')
    } catch (cause) {
      if (cause instanceof Refusal) return cause.response
      throw cause
    }
  }

  /**
   * Makes the encrypted books exactly `views`, under the IDs they had in
   * the plaintext library: a move run again after an interruption sends
   * only what changed, and drops books deleted meanwhile.
   */
  async function importBooks(views: BookView[]) {
    await reload()
    const planned: Change[] = []
    const keep = new Set(views.map((view) => view.id))
    for (const [id, entry] of books)
      if (!keep.has(id)) planned.push({ id, expectedVersion: entry.version })
    for (const view of views) {
      const book = storedFromView(view)
      const entry = books.get(view.id)
      // Resumed after an interruption: what is already there stays.
      if (entry && JSON.stringify(entry.book) === JSON.stringify(book)) continue
      if (deleted.has(view.id)) throw new Error('a deleted book came back')
      planned.push({ id: view.id, expectedVersion: entry?.version ?? 0n, book })
    }
    await change(() => ({ changes: planned, result: () => undefined }))
  }

  /** Every book, once the library is loaded (for the shelf, 4.9). */
  async function all() {
    await ensureLoaded()
    return list()
  }

  /**
   * The books with the library index they were read at: for a public copy,
   * which the server refuses if the library changed since (A3; a tab open
   * for long holds older books). `fresh` reads them from the server again.
   */
  async function snapshot(fresh = false) {
    if (fresh) loaded = undefined
    await ensureLoaded()
    return {
      books: list(),
      readAt: latestIndex && { audienceId: deps.audienceId, ...latestIndex },
    }
  }

  return { request, reload, list, all, snapshot, importBooks }
}

export type SealedBooks = ReturnType<typeof createSealedBooks>
