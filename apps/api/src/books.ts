import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'

import { normalizeAmazonProductUrl } from '../../shared/amazon-product-url'
import { parsePriceCode } from '../../shared/price-code'
import {
  bookGenres,
  canRate,
  inferGenre,
  isValidRating,
  readingStatuses,
} from '../../shared/book-classification'
import {
  normalizeLabelNumber,
  normalizeBookText,
  normalizePublisher,
  normalizeContributors,
  normalizePublishedDate,
  normalizeTitleText,
} from '../../shared/book-metadata'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { lookupBook } from './book-lookup'
import { catalogSuggestion } from '../../shared/book-catalog'

import {
  libraryEtag,
  libraryRevisionOnChanges,
  matchesEtag,
} from './library-revision'
import { movedInto, purgePlainLibrary } from './plaintext-purge'

const errorSchema = z.object({ error: z.string() })
const readingStatusSchema = z.enum(readingStatuses)
/** The owner's own score, 1.0 (lowest) to 5.0 in steps of 0.1. */
const ratingSchema = z
  .number()
  .refine(isValidRating, 'Rating must be 1.0–5.0 in steps of 0.1')
const toTenths = (rating: number | null) =>
  rating === null ? null : Math.round(rating * 10)
const unreadRatingError = 'Unread books cannot be rated'
const genreSchema = z.enum(bookGenres)
type Genre = (typeof bookGenres)[number]

/** Unique genres in `bookGenres` order. */
function normalizeGenres(genres: readonly Genre[]) {
  return bookGenres.filter((genre) => genres.includes(genre))
}

/** The stored JSON array, keeping only known genres. */
function parseGenres(value: string | null): Genre[] {
  try {
    const parsed: unknown = JSON.parse(value ?? '[]')
    return Array.isArray(parsed)
      ? normalizeGenres(
          parsed.filter((item): item is Genre =>
            (bookGenres as readonly unknown[]).includes(item),
          ),
        )
      : []
  } catch {
    return []
  }
}
/**
 * What a copy cost, as sent: yen, `none` for no price at all (a gift),
 * `unknown` for a price no one remembers, or null for not entered yet.
 */
const purchasePriceSchema = z
  .union([
    z.number().int().min(0).max(100_000_000),
    z.enum(['none', 'unknown']),
  ])
  .nullable()
type PurchasePriceInput = z.infer<typeof purchasePriceSchema>

/** The price as stored: the yen column and the reason there are none. */
function priceColumns(value: PurchasePriceInput) {
  return typeof value === 'number'
    ? { price: value, status: null }
    : { price: null, status: value }
}

const metadataSourceSchema = z.enum(['manual', 'openbd', 'ndl', 'google_books'])
const authorSchema = z.object({ name: z.string(), role: z.string().nullable() })
const copySchema = z.object({
  id: z.string(),
  format: z.enum(['paper', 'ebook', 'audiobook']),
  quantity: z.number().int().positive(),
  status: z.enum(['owned', 'loaned', 'removed']),
  acquisitionCondition: z.enum(['unknown', 'new', 'used']),
  purchasePrice: z.number().int().nonnegative().nullable(),
  /** Why there is no price: none at all, or not known. */
  priceStatus: z.enum(['none', 'unknown']).nullable(),
  locationId: z.string().nullable(),
  locationName: z.string().nullable(),
  acquiredDate: z.string().nullable(),
  notes: z.string().nullable(),
})
const bookSchema = z.object({
  id: z.string(),
  isbn13: z.string().nullable(),
  priceCode: z.string().nullable(),
  cCode: z.string().nullable(),
  listPriceExTax: z.number().int().nonnegative().nullable(),
  seriesId: z.string().nullable(),
  seriesName: z.string().nullable(),
  volumeNumber: z.string().nullable(),
  /** The imprint, such as `角川文庫`; unlike a series it groups nothing. */
  label: z.string().nullable(),
  /** The book's number within its label, such as `す-12-01` or `15706`. */
  labelNumber: z.string().nullable(),
  language: z.enum(['ja', 'ko', 'en', 'other']),
  tags: z.array(z.string()),
  edition: z.string().nullable(),
  title: z.string(),
  subtitle: z.string().nullable(),
  publisher: z.string().nullable(),
  publishedDate: z.string().nullable(),
  description: z.string().nullable(),
  /** The reader's own notes, in Markdown. */
  readingNote: z.string().nullable(),
  coverImageUrl: z.string().nullable(),
  /** The user judged this cover good (Amazon's count as good on their own). */
  coverApproved: z.boolean(),
  metadataSource: metadataSourceSchema,
  metadataSourceId: z.string().nullable(),
  amazonUrl: z.string().nullable(),
  amazonProductUrl: z.string().nullable(),
  authors: z.array(authorSchema),
  copies: z.array(copySchema),
  readingStatus: readingStatusSchema,
  /** Every genre of the book, in `bookGenres` order; empty when unset. */
  genres: z.array(genreSchema),
  rating: ratingSchema.nullable(),
  /**
   * The score as stored, also while the book is 積読 (when `rating` shows
   * none), so moving the library to encrypted storage keeps it.
   */
  keptRating: z.number().nullable(),
  /** Where the (first) copy is kept, such as `リビングの本棚`. */
  locationName: z.string().nullable(),
  /** Where the book is for now, such as `鞄の中`; null when in its place. */
  temporaryLocation: z.string().nullable(),
  temporaryLocationAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
const bookInputSchema = z.object({
  isbn: z.string().trim().min(1),
  priceCode: z.string().trim().max(13).nullable().optional(),
  seriesName: z.string().trim().max(300).nullable().optional(),
  volumeNumber: z.string().trim().max(50).nullable().optional(),
  label: z.string().trim().max(300).nullable().optional(),
  labelNumber: z.string().trim().max(100).nullable().optional(),
  language: z.enum(['ja', 'ko', 'en', 'other']).default('ja'),
  tags: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  edition: z.string().trim().max(100).nullable().optional(),
  readingStatus: readingStatusSchema.default('unread'),
  genres: z.array(genreSchema).max(bookGenres.length).optional(),
  /** Omitted on a new manga volume: it takes the series' rating. */
  rating: ratingSchema.nullable().optional(),
  /** Created on first use, like series names. Applies to every copy. */
  locationName: z.string().trim().max(100).nullable().optional(),
  title: z.string().trim().min(1).max(500),
  subtitle: z.string().trim().max(500).nullable().optional(),
  publisher: z.string().trim().max(300).nullable().optional(),
  publishedDate: z.string().trim().max(32).nullable().optional(),
  description: z.string().trim().max(20_000).nullable().optional(),
  coverImageUrl: z.string().url().nullable().optional(),
  metadataSource: metadataSourceSchema.default('manual'),
  metadataSourceId: z.string().trim().max(300).nullable().optional(),
  amazonUrl: z.string().url().nullable().optional(),
  amazonProductUrl: z
    .string()
    .url()
    .transform(normalizeAmazonProductUrl)
    .nullable()
    .optional(),
  authors: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(300),
        role: z.string().trim().max(100).nullable().optional(),
      }),
    )
    .default([]),
  copies: z
    .array(
      z.object({
        format: z.enum(['paper', 'ebook', 'audiobook']).default('paper'),
        quantity: z.number().int().min(1).max(999).default(1),
        status: z.enum(['owned', 'loaned', 'removed']).default('owned'),
        acquisitionCondition: z.enum(['unknown', 'new', 'used']).default('new'),
        purchasePrice: purchasePriceSchema.optional(),
        locationId: z.string().nullable().optional(),
        acquiredDate: z.string().max(32).nullable().optional(),
        notes: z.string().max(5000).nullable().optional(),
      }),
    )
    .default([
      {
        format: 'paper',
        quantity: 1,
        status: 'owned',
        acquisitionCondition: 'new',
      },
    ]),
})

type BookRow = {
  amazon_url: string | null
  amazon_product_url: string | null
  cover_image_url: string | null
  cover_approved_url?: string | null
  created_at: number
  description: string | null
  reading_note?: string | null
  id: string
  isbn13: string | null
  price_code: string | null
  c_code: string | null
  list_price_ex_tax: number | null
  series_id: string | null
  series_name: string | null
  volume_number: string | null
  label: string | null
  label_number: string | null
  temporary_location: string | null
  temporary_location_at: number | null
  language: 'ja' | 'ko' | 'en' | 'other'
  edition: string | null
  metadata_source: 'manual' | 'openbd' | 'ndl' | 'google_books'
  metadata_source_id: string | null
  published_date: string | null
  publisher: string | null
  subtitle: string | null
  title: string
  reading_status: (typeof readingStatuses)[number]
  genres: string | null
  rating_tenths: number | null
  updated_at: number
}

export function normalizeIsbn(value?: string) {
  if (!value) return null
  const normalized = value.replace(/[-\s]/g, '').toUpperCase()
  if (!/^\d{13}$/.test(normalized)) return null
  const expected = Number(normalized[12])
  const sum = normalized
    .slice(0, 12)
    .split('')
    .reduce((total, digit, index) => {
      return total + Number(digit) * (index % 2 === 0 ? 1 : 3)
    }, 0)
  return (10 - (sum % 10)) % 10 === expected ? normalized : null
}

/**
 * Accepts both `192` and the older `191` price barcodes. Only `192` stores a
 * price before tax; a `191` price may include tax, so `listPriceExTax` stays
 * empty for it rather than recording a wrong value.
 */
export function parseJapaneseBookPriceCode(value?: string | null) {
  const parsed = parsePriceCode(value)
  if (!parsed) return null
  return {
    priceCode: parsed.priceCode,
    cCode: parsed.cCode,
    listPriceExTax: parsed.priceExcludesTax ? parsed.price : null,
  }
}

async function sessionUserId(headers: Headers, env: AuthBindings) {
  const session = await createAuth(env).api.getSession({ headers })
  return session?.user.id
}

/**
 * The signed-in user of a request about the plaintext library. Once their
 * library is encrypted, the plaintext books are no longer their library: a
 * page left open from before must not read or change them (410).
 */
async function getUserId(headers: Headers, env: AuthBindings) {
  const userId = await sessionUserId(headers, env)
  if (userId && (await isSealed(env.DB, userId)))
    throw new HTTPException(410, {
      res: Response.json(
        { error: 'The library is encrypted now' },
        { status: 410 },
      ),
    })
  return userId
}

async function sealedState(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      'SELECT audience_id, sealed_at FROM library_sealed WHERE user_id = ?',
    )
    .bind(userId)
    .first<{ audience_id: string; sealed_at: number }>()
  return row ? { audienceId: row.audience_id } : undefined
}

async function isSealed(db: D1Database, userId: string) {
  const rows = await db
    .prepare('SELECT sealed_at FROM library_sealed WHERE user_id = ?')
    .bind(userId)
    .all<{ sealed_at: number }>()
  return rows.results.some((row) => typeof row.sealed_at === 'number')
}

function mapBook(
  row: BookRow,
  authors: AuthorRow[],
  copies: CopyRow[],
  tags: TagRow[],
) {
  return {
    id: row.id,
    isbn13: row.isbn13,
    priceCode: row.price_code,
    cCode: row.c_code,
    listPriceExTax: row.list_price_ex_tax,
    seriesId: row.series_id,
    seriesName: row.series_name,
    volumeNumber: row.volume_number,
    label: row.label,
    labelNumber: row.label_number ?? null,
    temporaryLocation: row.temporary_location ?? null,
    temporaryLocationAt:
      row.temporary_location_at == null
        ? null
        : new Date(row.temporary_location_at).toISOString(),
    language: row.language,
    tags: tags.map((tag) => tag.name),
    edition: row.edition,
    title: row.title,
    subtitle: row.subtitle,
    publisher: row.publisher,
    publishedDate: row.published_date,
    description: row.description,
    readingNote: row.reading_note ?? null,
    coverImageUrl: row.cover_image_url,
    coverApproved:
      !!row.cover_image_url && row.cover_approved_url === row.cover_image_url,
    metadataSource: row.metadata_source,
    metadataSourceId: row.metadata_source_id,
    amazonUrl: row.amazon_url,
    amazonProductUrl: row.amazon_product_url,
    authors: authors.map((author) => ({
      name: author.name,
      role: author.role,
    })),
    copies: copies.map((copy) => ({
      id: copy.id,
      format: copy.format,
      quantity: copy.quantity,
      status: copy.status,
      acquisitionCondition: copy.acquisition_condition,
      purchasePrice: copy.purchase_price,
      priceStatus: copy.price_status ?? null,
      locationId: copy.location_id,
      locationName: copy.location_name,
      acquiredDate: copy.acquired_date,
      notes: copy.notes,
    })),
    readingStatus: row.reading_status,
    genres: parseGenres(row.genres),
    // A 積読 book keeps its stored score but shows none until it is read.
    rating:
      canRate(row.reading_status) && row.rating_tenths != null
        ? row.rating_tenths / 10
        : null,
    keptRating: row.rating_tenths == null ? null : row.rating_tenths / 10,
    locationName:
      copies.map((copy) => copy.location_name).find(Boolean) ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

type AuthorRow = { name: string; role: string | null }
type TagRow = { name: string }
type CopyRow = {
  acquisition_condition: 'unknown' | 'new' | 'used'
  acquired_date: string | null
  format: 'paper' | 'ebook' | 'audiobook'
  id: string
  location_id: string | null
  location_name: string | null
  notes: string | null
  quantity: number
  purchase_price: number | null
  price_status: 'none' | 'unknown' | null
  status: 'owned' | 'loaned' | 'removed'
}

async function loadBook(db: D1Database, userId: string, id: string) {
  const row = await db
    .prepare(
      `SELECT b.*, s.name AS series_name FROM book b
       LEFT JOIN book_series s ON s.id = b.series_id
       WHERE b.id = ? AND b.user_id = ?`,
    )
    .bind(id, userId)
    .first<BookRow>()
  if (!row) return null
  const [authors, copies, tags] = await Promise.all([
    db
      .prepare(
        'SELECT name, role FROM book_author WHERE book_id = ? ORDER BY position',
      )
      .bind(id)
      .all<AuthorRow>(),
    db
      .prepare(
        `SELECT c.id, c.format, c.quantity, c.status, c.acquisition_condition,
                c.purchase_price, c.price_status, c.location_id,
                l.name AS location_name, c.acquired_date, c.notes
         FROM book_copy c
         LEFT JOIN library_location l ON l.id = c.location_id
         WHERE c.book_id = ? ORDER BY c.created_at, c.id`,
      )
      .bind(id)
      .all<CopyRow>(),
    db
      .prepare(
        `SELECT t.name FROM book_tag t
         INNER JOIN book_tag_assignment a ON a.tag_id = t.id
         WHERE a.book_id = ? ORDER BY t.name`,
      )
      .bind(id)
      .all<TagRow>(),
  ])
  return mapBook(row, authors.results, copies.results, tags.results)
}

/**
 * Contributors of the most recently updated book in the user's series, so a
 * new volume can reuse roles such as 原作 and 漫画 instead of entering them
 * again. Returns an empty list when the series is unknown or has no authors.
 */
async function seriesAuthors(
  db: D1Database,
  userId: string,
  seriesName?: string | null,
) {
  const name = normalizeBookText(seriesName)
  if (!name) return []
  const latest = await db
    .prepare(
      `SELECT b.id FROM book b
       INNER JOIN book_series s ON s.id = b.series_id
       WHERE b.user_id = ? AND s.user_id = ? AND s.name = ?
         AND EXISTS (SELECT 1 FROM book_author a WHERE a.book_id = b.id)
       -- The highest numbered volume, not the last edited one: fixing an old
       -- volume must not make its authors the default for new ones.
       ORDER BY
         CASE WHEN b.volume_number GLOB '[0-9]*'
           THEN CAST(b.volume_number AS INTEGER) END DESC NULLS LAST,
         b.published_date DESC NULLS LAST,
         b.created_at DESC
       LIMIT 1`,
    )
    .bind(userId, userId, name)
    .first<{ id: string }>()
  if (!latest) return []
  const authors = await db
    .prepare(
      'SELECT name, role FROM book_author WHERE book_id = ? ORDER BY position',
    )
    .bind(latest.id)
    .all<AuthorRow>()
  return authors.results.map((author) => ({
    name: author.name,
    role: author.role,
  }))
}

async function resolveSeriesId(
  db: D1Database,
  userId: string,
  seriesName?: string | null,
) {
  const name = normalizeBookText(seriesName)
  if (!name) return null
  const existing = await db
    .prepare('SELECT id FROM book_series WHERE user_id = ? AND name = ?')
    .bind(userId, name)
    .first<{ id: string }>()
  if (existing) return existing.id
  const id = crypto.randomUUID()
  const now = Date.now()
  await db
    .prepare(
      `INSERT INTO book_series (id, user_id, name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(id, userId, name, now, now)
    .run()
  return id
}

/** Find or create the user's storage location by name. */
async function resolveLocationId(
  db: D1Database,
  userId: string,
  locationName?: string | null,
) {
  const name = normalizeBookText(locationName)
  if (!name) return null
  const existing = await db
    .prepare('SELECT id FROM library_location WHERE user_id = ? AND name = ?')
    .bind(userId, name)
    .first<{ id: string }>()
  if (existing) return existing.id
  const id = crypto.randomUUID()
  const now = Date.now()
  await db
    .prepare(
      `INSERT INTO library_location (id, user_id, name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(id, userId, name, now, now)
    .run()
  return id
}

async function resolveTagIds(
  db: D1Database,
  userId: string,
  tagNames: string[],
) {
  const names = [
    ...new Set(
      tagNames.map(normalizeBookText).filter((name): name is string => !!name),
    ),
  ]
  return Promise.all(
    names.map(async (name) => {
      const existing = await db
        .prepare('SELECT id FROM book_tag WHERE user_id = ? AND name = ?')
        .bind(userId, name)
        .first<{ id: string }>()
      if (existing) return existing.id
      const id = crypto.randomUUID()
      const now = Date.now()
      await db
        .prepare(
          `INSERT INTO book_tag (id, user_id, name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(id, userId, name, now, now)
        .run()
      return id
    }),
  )
}

export const booksApp = new OpenAPIHono<{ Bindings: AuthBindings }>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})

// Every change to the books raises the user's library revision, in the
// same transaction as the change itself.
booksApp.use(
  '*',
  libraryRevisionOnChanges((env, headers) => sessionUserId(headers, env)),
)

const notModified = {
  304: { description: 'Unchanged since the ETag the client holds' },
}

/**
 * Answers 304 when the client already holds this user's library as it is;
 * otherwise sets the ETag for the answer about to be sent.
 */
async function unchangedSince(
  c: Context<{ Bindings: AuthBindings }>,
  userId: string,
) {
  const etag = await libraryEtag(c.env, userId)
  // Kept by the browser, but always checked before use.
  c.header('Cache-Control', 'private, no-cache')
  c.header('ETag', etag)
  return matchesEtag(c.req.header('If-None-Match'), etag)
}

const lookupResultSchema = bookInputSchema
  .omit({
    copies: true,
    isbn: true,
    seriesName: true,
    volumeNumber: true,
    label: true,
    labelNumber: true,
    language: true,
    tags: true,
    edition: true,
    readingStatus: true,
    locationName: true,
  })
  .extend({
    /** The genre the catalog data suggests; the user may add others. */
    genre: genreSchema.nullable(),
    /**
     * Clues the client re-checks with `inferGenre` once a price barcode (and
     * its C-code) is scanned after the lookup.
     */
    classification: z.object({
      cCode: z.string().nullable(),
      ndc: z.array(z.string()),
      labels: z.array(z.string()),
    }),
    isbn13: z.string(),
    metadataSource: z.enum(['openbd', 'ndl', 'google_books']),
    metadataSourceId: z.string(),
    amazonUrl: z.string().url(),
    amazonProductUrl: z.string().url().nullable(),
    authors: z.array(authorSchema),
    seriesName: z.string().nullable(),
    volumeNumber: z.string().nullable(),
    /**
     * `catalog` when the series came from openBD/NDL data by rule; the user
     * confirms it.
     */
    seriesSuggestedBy: z.enum(['catalog']).nullable(),
    /** The catalog's label (`角川文庫`, `ジャンプコミックス`), if any. */
    labelName: z.string().nullable(),
    /** The book's number within that label (`す-12-01`), if the catalog has it. */
    labelNumber: z.string().nullable(),
    /** True when `authors` were copied from the latest volume of the series. */
    authorsFromSeries: z.boolean(),
    catalogAuthors: z.array(authorSchema),
  })

const lookupRoute = createRoute({
  method: 'get',
  path: '/lookup',
  request: {
    query: z.object({
      isbn: z.string(),
      priceCode: z.string().optional(),
    }),
  },
  responses: {
    200: {
      content: { 'application/json': { schema: lookupResultSchema } },
      description: 'Book metadata',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Invalid ISBN',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    404: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Metadata not found',
    },
  },
})

booksApp.openapi(lookupRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const query = c.req.valid('query')
  const isbn13 = normalizeIsbn(query.isbn)
  if (!isbn13) return c.json({ error: 'Invalid ISBN-13' }, 400)
  const [result, series] = await Promise.all([
    lookupBook(isbn13, c.env),
    c.env.DB.prepare(
      'SELECT name FROM book_series WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200',
    )
      .bind(userId)
      .all<{ name: string }>(),
  ])
  if (!result) return c.json({ error: 'Book metadata not found' }, 404)
  // The series the user has, and the authors of the latest volume of the
  // suggested one, decide its spelling and its contributors.
  const existingSeries = series.results.map((row) => row.name)
  const suggestion = catalogSuggestion(result, {
    priceCode: query.priceCode,
    existingSeries,
    seriesAuthors: () => [],
  })
  const previousAuthors = await seriesAuthors(
    c.env.DB,
    userId,
    suggestion.seriesName,
  )
  return c.json(
    previousAuthors.length > 0
      ? { ...suggestion, authors: previousAuthors, authorsFromSeries: true }
      : suggestion,
    200,
  )
})

const catalogRoute = createRoute({
  method: 'get',
  path: '/catalog',
  request: { query: z.object({ isbn: z.string() }) },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: lookupResultSchema
            .pick({
              isbn13: true,
              title: true,
              subtitle: true,
              publisher: true,
              publishedDate: true,
              description: true,
              coverImageUrl: true,
              metadataSource: true,
              metadataSourceId: true,
              amazonUrl: true,
              amazonProductUrl: true,
              authors: true,
            })
            .extend({
              seriesHints: z.array(
                z.object({ label: z.string(), value: z.string() }),
              ),
            }),
        },
      },
      description:
        'What the catalogs say about the ISBN, without anything of the user’s library: the browser matches it against the encrypted library itself (`catalogSuggestion`)',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Invalid ISBN',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    404: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Metadata not found',
    },
  },
})

booksApp.openapi(catalogRoute, async (c) => {
  const userId = await sessionUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const isbn13 = normalizeIsbn(c.req.valid('query').isbn)
  if (!isbn13) return c.json({ error: 'Invalid ISBN-13' }, 400)
  const result = await lookupBook(isbn13, c.env)
  if (!result) return c.json({ error: 'Book metadata not found' }, 404)
  return c.json(result, 200)
})

const sealedRoute = createRoute({
  method: 'post',
  path: '/sealed',
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: z
            .object({
              /** The revision the move read the books at (GET /sealed). */
              expectedRevision: z.number().int().min(0),
              audienceId: z
                .string()
                .regex(
                  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
                ),
            })
            .strict(),
        },
      },
    },
  },
  responses: {
    204: {
      description:
        'The library is encrypted now: the plaintext books API refuses this user from here on',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Invalid request',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    409: {
      content: { 'application/json': { schema: errorSchema } },
      description:
        'The books changed since the move read them, it moved to another audience, or the signed-in user changed',
    },
  },
})

booksApp.openapi(sealedRoute, async (c) => {
  const userId = await sessionUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  // As in keys.ts: the move names the user it was prepared for.
  const expected = c.req.header('X-Expected-User')
  if (!expected) return c.json({ error: 'Invalid request' }, 400)
  if (expected !== userId)
    return c.json({ error: 'The signed-in user changed' }, 409)
  const { expectedRevision, audienceId } = c.req.valid('json')
  // Only over the books the move read: a book added or changed meanwhile
  // (another tab, another device) must not be left behind in plaintext.
  // The plaintext books go in the same batch, once the move is recorded.
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO library_sealed (user_id, audience_id, sealed_at)
       SELECT ?1, ?2, ?3 WHERE COALESCE(
         (SELECT revision FROM library_revision WHERE user_id = ?1), 0) = ?4
         AND ${movedInto('book', 1)}
       ON CONFLICT(user_id) DO NOTHING`,
    ).bind(userId, audienceId, Date.now(), expectedRevision),
    ...purgePlainLibrary(c.env.DB, userId, audienceId),
  ])
  const sealed = await sealedState(c.env.DB, userId)
  if (sealed?.audienceId !== audienceId)
    return c.json({ error: 'The library changed; move it again' }, 409)
  return c.body(null, 204)
})

const sealedStatusRoute = createRoute({
  method: 'get',
  path: '/sealed',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            sealed: z.boolean(),
            /** The audience the books went to, once sealed. */
            audienceId: z.string().nullable(),
            /** The library's revision now, for the move (POST). */
            revision: z.number(),
          }),
        },
      },
      description: 'Whether the library is encrypted now',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

booksApp.openapi(sealedStatusRoute, async (c) => {
  const userId = await sessionUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  c.header('Cache-Control', 'no-store')
  const [sealed, revision] = await Promise.all([
    sealedState(c.env.DB, userId),
    c.env.DB.prepare('SELECT revision FROM library_revision WHERE user_id = ?')
      .bind(userId)
      .first<{ revision: number }>(),
  ])
  return c.json(
    {
      sealed: !!sealed,
      audienceId: sealed?.audienceId ?? null,
      revision: revision?.revision ?? 0,
    },
    200,
  )
})

const listSeriesRoute = createRoute({
  method: 'get',
  path: '/series',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.array(z.object({ id: z.string(), name: z.string() })),
        },
      },
      description: 'Previously used book series',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

booksApp.openapi(listSeriesRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const rows = await c.env.DB.prepare(
    `SELECT s.id, s.name FROM book_series s
     LEFT JOIN book b ON b.series_id = s.id
     WHERE s.user_id = ?
     GROUP BY s.id, s.name
     ORDER BY MAX(COALESCE(b.updated_at, s.updated_at)) DESC, s.name`,
  )
    .bind(userId)
    .all<{ id: string; name: string }>()
  return c.json(rows.results, 200)
})

/**
 * The score (in tenths) most read volumes of the user's series share, or null
 * if none is rated.
 */
async function seriesRatingTenths(
  db: D1Database,
  userId: string,
  seriesId: string,
  excludeBookId = '',
) {
  const row = await db
    .prepare(
      `SELECT rating_tenths FROM book
       WHERE user_id = ? AND series_id = ? AND id != ?
         AND rating_tenths IS NOT NULL AND reading_status != 'unread'
       GROUP BY rating_tenths
       ORDER BY COUNT(*) DESC, MAX(updated_at) DESC LIMIT 1`,
    )
    .bind(userId, seriesId, excludeBookId)
    .first<{ rating_tenths: number }>()
  return row?.rating_tenths ?? null
}

const seriesRatingRoute = createRoute({
  method: 'put',
  path: '/series/{id}/rating',
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({ rating: ratingSchema.nullable() }),
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': { schema: z.object({ updated: z.number() }) },
      },
      description:
        'Every read book of the series now has this rating; 積読 volumes are left unrated',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    404: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Not found',
    },
  },
})

booksApp.openapi(seriesRatingRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const seriesId = c.req.valid('param').id
  const { rating } = c.req.valid('json')
  const series = await c.env.DB.prepare(
    'SELECT id FROM book_series WHERE id = ? AND user_id = ?',
  )
    .bind(seriesId, userId)
    .first()
  if (!series) return c.json({ error: 'Not found' }, 404)
  const now = Date.now()
  const [result] = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE book SET rating_tenths = ?, updated_at = ?
       WHERE user_id = ? AND series_id = ? AND reading_status != 'unread'`,
    ).bind(toTenths(rating), now, userId, seriesId),
    // 積読 volumes drop any score they kept, so they take the series' new
    // one when they are read.
    c.env.DB.prepare(
      `UPDATE book SET rating_tenths = NULL
       WHERE user_id = ? AND series_id = ? AND reading_status = 'unread'
         AND rating_tenths IS NOT NULL`,
    ).bind(userId, seriesId),
  ])
  return c.json({ updated: result.meta.changes }, 200)
})

const seriesAuthorsRoute = createRoute({
  method: 'get',
  path: '/series/authors',
  request: { query: z.object({ name: z.string().trim().min(1).max(300) }) },
  responses: {
    200: {
      content: { 'application/json': { schema: z.array(authorSchema) } },
      description:
        'Contributors of the latest volume in one of the user’s series (empty when unknown)',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

booksApp.openapi(seriesAuthorsRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  return c.json(
    await seriesAuthors(c.env.DB, userId, c.req.valid('query').name),
    200,
  )
})

const listTagsRoute = createRoute({
  method: 'get',
  path: '/tags',
  responses: {
    200: {
      content: { 'application/json': { schema: z.array(z.string()) } },
      description: 'Previously used book tags',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

booksApp.openapi(listTagsRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const rows = await c.env.DB.prepare(
    `SELECT t.name FROM book_tag t
     LEFT JOIN book_tag_assignment a ON a.tag_id = t.id
     LEFT JOIN book b ON b.id = a.book_id
     WHERE t.user_id = ?
     GROUP BY t.id, t.name
     ORDER BY MAX(COALESCE(b.updated_at, t.updated_at)) DESC, t.name`,
  )
    .bind(userId)
    .all<{ name: string }>()
  return c.json(
    rows.results.map((row) => row.name),
    200,
  )
})

const listAuthorsRoute = createRoute({
  method: 'get',
  path: '/authors',
  responses: {
    200: {
      content: { 'application/json': { schema: z.array(z.string()) } },
      description: 'Names of contributors in the library, most recent first',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

booksApp.openapi(listAuthorsRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const rows = await c.env.DB.prepare(
    `SELECT a.name FROM book_author a
     INNER JOIN book b ON b.id = a.book_id
     WHERE b.user_id = ?
     GROUP BY a.name
     ORDER BY MAX(b.updated_at) DESC, a.name`,
  )
    .bind(userId)
    .all<{ name: string }>()
  return c.json(
    rows.results.map((row) => row.name),
    200,
  )
})

const listLocationsRoute = createRoute({
  method: 'get',
  path: '/locations',
  responses: {
    200: {
      content: { 'application/json': { schema: z.array(z.string()) } },
      description: 'Previously used storage locations, most recent first',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

booksApp.openapi(listLocationsRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const rows = await c.env.DB.prepare(
    `SELECT l.name FROM library_location l
     LEFT JOIN book_copy c ON c.location_id = l.id
     WHERE l.user_id = ?
     GROUP BY l.id, l.name
     ORDER BY MAX(COALESCE(c.updated_at, l.updated_at)) DESC, l.name`,
  )
    .bind(userId)
    .all<{ name: string }>()
  return c.json(
    rows.results.map((row) => row.name),
    200,
  )
})

const listRoute = createRoute({
  method: 'get',
  path: '/',
  request: {
    query: z.object({
      q: z.string().trim().max(200).optional(),
      // Every book by default: the list page filters and sorts on the client.
      limit: z.coerce.number().int().min(1).max(10_000).optional(),
    }),
  },
  responses: {
    ...notModified,
    200: {
      content: { 'application/json': { schema: z.array(bookSchema) } },
      description: 'Books, most recently updated first',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

/**
 * Load many books with a fixed number of queries. Related rows are selected by
 * joining on the owner instead of binding each id, as D1 limits a statement to
 * 100 bound parameters.
 */
async function loadBooks(db: D1Database, userId: string, rows: BookRow[]) {
  if (rows.length === 0) return []
  const [authors, copies, tags] = await Promise.all([
    db
      .prepare(
        `SELECT a.book_id, a.name, a.role FROM book_author a
         INNER JOIN book b ON b.id = a.book_id
         WHERE b.user_id = ? ORDER BY a.book_id, a.position`,
      )
      .bind(userId)
      .all<AuthorRow & { book_id: string }>(),
    db
      .prepare(
        `SELECT c.book_id, c.id, c.format, c.quantity, c.status,
                c.acquisition_condition, c.purchase_price, c.price_status,
                c.location_id,
                l.name AS location_name, c.acquired_date, c.notes
         FROM book_copy c
         INNER JOIN book b ON b.id = c.book_id
         LEFT JOIN library_location l ON l.id = c.location_id
         WHERE b.user_id = ? ORDER BY c.book_id, c.created_at, c.id`,
      )
      .bind(userId)
      .all<CopyRow & { book_id: string }>(),
    db
      .prepare(
        `SELECT a.book_id, t.name FROM book_tag t
         INNER JOIN book_tag_assignment a ON a.tag_id = t.id
         INNER JOIN book b ON b.id = a.book_id
         WHERE b.user_id = ? ORDER BY a.book_id, t.name`,
      )
      .bind(userId)
      .all<TagRow & { book_id: string }>(),
  ])
  const group = <T extends { book_id: string }>(items: T[]) => {
    const byBook = new Map<string, T[]>()
    for (const item of items) {
      const list = byBook.get(item.book_id)
      if (list) list.push(item)
      else byBook.set(item.book_id, [item])
    }
    return byBook
  }
  const authorsByBook = group(authors.results)
  const copiesByBook = group(copies.results)
  const tagsByBook = group(tags.results)
  return rows.map((row) =>
    mapBook(
      row,
      authorsByBook.get(row.id) ?? [],
      copiesByBook.get(row.id) ?? [],
      tagsByBook.get(row.id) ?? [],
    ),
  )
}

booksApp.openapi(listRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  if (await unchangedSince(c, userId)) return c.body(null, 304)
  const { q, limit } = c.req.valid('query')
  const pattern = `%${q ?? ''}%`
  const rows = await c.env.DB.prepare(
    `SELECT b.*, s.name AS series_name FROM book b
     LEFT JOIN book_series s ON s.id = b.series_id
     WHERE b.user_id = ? AND (? = '' OR b.title LIKE ? OR b.isbn13 LIKE ? OR s.name LIKE ?
       OR EXISTS (SELECT 1 FROM book_author a WHERE a.book_id = b.id AND a.name LIKE ?)
       OR EXISTS (SELECT 1 FROM book_tag_assignment ta INNER JOIN book_tag t ON t.id = ta.tag_id
                  WHERE ta.book_id = b.id AND t.name LIKE ?))
     ORDER BY b.updated_at DESC, b.id LIMIT ?`,
  )
    .bind(
      userId,
      q ?? '',
      pattern,
      pattern,
      pattern,
      pattern,
      pattern,
      limit ?? -1,
    )
    .all<BookRow>()
  return c.json(await loadBooks(c.env.DB, userId, rows.results), 200)
})

const createBookRoute = createRoute({
  method: 'post',
  path: '/',
  request: {
    body: { content: { 'application/json': { schema: bookInputSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: bookSchema } },
      description: 'Created',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Invalid ISBN',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    409: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Duplicate ISBN',
    },
  },
})

booksApp.openapi(createBookRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const input = c.req.valid('json')
  const isbn13 = normalizeIsbn(input.isbn)
  if (!isbn13) return c.json({ error: 'Invalid ISBN-13' }, 400)
  const title = normalizeTitleText(input.title)
  if (!title) return c.json({ error: 'Title is required' }, 400)
  const authors = normalizeContributors(input.authors)
  const price = parseJapaneseBookPriceCode(input.priceCode)
  if (input.priceCode && !price) {
    return c.json({ error: 'Invalid Japanese book price code' }, 400)
  }
  const existing = await c.env.DB.prepare(
    'SELECT id FROM book WHERE user_id = ? AND isbn13 = ?',
  )
    .bind(userId, isbn13)
    .first()
  if (existing) return c.json({ error: 'ISBN already registered' }, 409)

  const id = crypto.randomUUID()
  const now = Date.now()
  const genres = normalizeGenres(input.genres ?? [])
  const seriesId = await resolveSeriesId(c.env.DB, userId, input.seriesName)
  const tagIds = await resolveTagIds(c.env.DB, userId, input.tags)
  // Locations come from the user's own names only; a client-supplied id could
  // point at another account's location.
  const locationId = await resolveLocationId(
    c.env.DB,
    userId,
    input.locationName,
  )
  if (input.rating != null && !canRate(input.readingStatus)) {
    return c.json({ error: unreadRatingError }, 400)
  }
  // Manga are rated as a whole series, so a new volume that is already read
  // starts with the rating the series has. Other books are rated one by one.
  const ratingTenths =
    input.rating !== undefined
      ? toTenths(input.rating)
      : genres.includes('manga') && seriesId && canRate(input.readingStatus)
        ? await seriesRatingTenths(c.env.DB, userId, seriesId)
        : null
  const statements = [
    c.env.DB.prepare(
      `INSERT INTO book
       (id, user_id, isbn13, price_code, c_code, list_price_ex_tax,
        series_id, volume_number, label, label_number, language, edition, reading_status,
        genres, rating_tenths, title, subtitle, publisher, published_date,
        description, cover_image_url, metadata_source, metadata_source_id,
        metadata_updated_at, amazon_url, amazon_product_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      userId,
      isbn13,
      price?.priceCode ?? null,
      price?.cCode ?? null,
      price?.listPriceExTax ?? null,
      seriesId,
      normalizeBookText(input.volumeNumber),
      normalizeBookText(input.label),
      normalizeLabelNumber(input.labelNumber),
      input.language,
      normalizeBookText(input.edition),
      input.readingStatus,
      JSON.stringify(genres),
      ratingTenths,
      title,
      normalizeTitleText(input.subtitle),
      normalizePublisher(input.publisher),
      normalizePublishedDate(input.publishedDate),
      input.description || null,
      input.coverImageUrl ?? null,
      input.metadataSource,
      input.metadataSourceId ?? null,
      input.metadataSource === 'manual' ? null : now,
      input.amazonUrl ?? null,
      input.amazonProductUrl ?? null,
      now,
      now,
    ),
    ...authors.map((author, position) =>
      c.env.DB.prepare(
        'INSERT INTO book_author (book_id, position, name, role) VALUES (?, ?, ?, ?)',
      ).bind(id, position, author.name, author.role),
    ),
    ...tagIds.map((tagId) =>
      c.env.DB.prepare(
        'INSERT INTO book_tag_assignment (book_id, tag_id) VALUES (?, ?)',
      ).bind(id, tagId),
    ),
    ...input.copies.map((copy) =>
      c.env.DB.prepare(
        `INSERT INTO book_copy
         (id, book_id, location_id, format, quantity, status,
          acquisition_condition, purchase_price, price_status, acquired_date,
          notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        id,
        locationId,
        copy.format,
        copy.quantity,
        copy.status,
        copy.acquisitionCondition,
        // A new copy sent without a price costs what the price code says;
        // an explicit null stays 未入力.
        copy.purchasePrice === undefined
          ? copy.acquisitionCondition === 'new'
            ? (parsePriceCode(input.priceCode)?.price ?? null)
            : null
          : priceColumns(copy.purchasePrice).price,
        copy.purchasePrice === undefined
          ? null
          : priceColumns(copy.purchasePrice).status,
        copy.acquiredDate ?? null,
        copy.notes ?? null,
        now,
        now,
      ),
    ),
  ]
  await c.env.DB.batch(statements)
  const created = await loadBook(c.env.DB, userId, id)
  if (!created) throw new Error('Created book could not be loaded')
  return c.json(created, 201)
})

const getBookRoute = createRoute({
  method: 'get',
  path: '/{id}',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    ...notModified,
    200: {
      content: { 'application/json': { schema: bookSchema } },
      description: 'Book',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    404: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Not found',
    },
  },
})

booksApp.openapi(getBookRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  if (await unchangedSince(c, userId)) return c.body(null, 304)
  const found = await loadBook(c.env.DB, userId, c.req.valid('param').id)
  return found ? c.json(found, 200) : c.json({ error: 'Not found' }, 404)
})

const updateBookSchema = bookInputSchema
  .omit({ copies: true })
  .partial()
  .extend({
    isbn: z.string().nullable().optional(),
    // No defaults on PATCH: an omitted field must stay unchanged. `partial()`
    // keeps `.default()`, which reset tags to none, the language to ja, and
    // the source to manual, and dropped every author, on each PATCH that
    // left them out.
    readingStatus: readingStatusSchema.optional(),
    language: z.enum(['ja', 'ko', 'en', 'other']).optional(),
    tags: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
    metadataSource: metadataSourceSchema.optional(),
    authors: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(300),
          role: z.string().trim().max(100).nullable().optional(),
        }),
      )
      .optional(),
    /** Set where the book is for now; null puts it back in its place. */
    temporaryLocation: z.string().trim().max(100).nullable().optional(),
    /** What every copy of the book cost (see `purchasePriceSchema`). */
    purchasePrice: purchasePriceSchema.optional(),
    /** Judges the book's cover good, or takes that back. */
    coverApproved: z.boolean().optional(),
    /** The reader's own notes, in Markdown; empty clears them. */
    readingNote: z.string().max(200_000).nullable().optional(),
    /**
     * The note this one was written on. When given, the note is saved only
     * if it is still that one; otherwise 409 with the note as it now is.
     */
    readingNoteBase: z.string().max(200_000).nullable().optional(),
  })
const updateBookRoute = createRoute({
  method: 'patch',
  path: '/{id}',
  request: {
    params: z.object({ id: z.string() }),
    body: { content: { 'application/json': { schema: updateBookSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: bookSchema } },
      description: 'Updated',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Invalid ISBN',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    409: {
      content: {
        'application/json': {
          schema: errorSchema.extend({
            /** On a reading note conflict: the note as it now is. */
            readingNote: z.string().nullable().optional(),
          }),
        },
      },
      description:
        'Duplicate ISBN, or the reading note was changed since readingNoteBase',
    },
    404: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Not found',
    },
  },
})

booksApp.openapi(updateBookRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const id = c.req.valid('param').id
  const existing = await c.env.DB.prepare(
    `SELECT reading_status, genres, series_id, rating_tenths, price_code,
            cover_image_url
     FROM book WHERE id = ? AND user_id = ?`,
  )
    .bind(id, userId)
    .first<{
      reading_status: (typeof readingStatuses)[number]
      genres: string | null
      series_id: string | null
      rating_tenths: number | null
      price_code: string | null
      cover_image_url: string | null
    }>()
  if (!existing) return c.json({ error: 'Not found' }, 404)
  const input = c.req.valid('json')
  const nextStatus = input.readingStatus ?? existing.reading_status
  if (input.rating != null && !canRate(nextStatus)) {
    return c.json({ error: unreadRatingError }, 400)
  }
  const title =
    input.title === undefined ? undefined : normalizeTitleText(input.title)
  if (title === null) return c.json({ error: 'Title is required' }, 400)
  // A price code entered later fills in what a new copy cost.
  let newCopyPrice: { price: number | null; previous: number | null } | null =
    null
  const setters = ['updated_at = ?']
  const values: (number | string | null)[] = [Date.now()]
  const add = (column: string, value: number | string | null) => {
    setters.push(`${column} = ?`)
    values.push(value)
  }
  if (input.isbn !== undefined) {
    const isbn13 = input.isbn === null ? null : normalizeIsbn(input.isbn)
    if (input.isbn !== null && !isbn13) {
      return c.json({ error: 'Invalid ISBN-13' }, 400)
    }
    if (isbn13) {
      const duplicate = await c.env.DB.prepare(
        'SELECT id FROM book WHERE user_id = ? AND isbn13 = ? AND id != ?',
      )
        .bind(userId, isbn13, id)
        .first()
      if (duplicate) {
        return c.json({ error: 'ISBN already registered' }, 409)
      }
    }
    add('isbn13', isbn13)
  }
  if (input.priceCode !== undefined) {
    const price = parseJapaneseBookPriceCode(input.priceCode)
    if (input.priceCode && !price) {
      return c.json({ error: 'Invalid Japanese book price code' }, 400)
    }
    add('price_code', price?.priceCode ?? null)
    add('c_code', price?.cCode ?? null)
    add('list_price_ex_tax', price?.listPriceExTax ?? null)
    newCopyPrice = {
      price: parsePriceCode(input.priceCode)?.price ?? null,
      previous: parsePriceCode(existing.price_code)?.price ?? null,
    }
  }
  if (input.temporaryLocation !== undefined) {
    const place = normalizeBookText(input.temporaryLocation)
    add('temporary_location', place)
    add('temporary_location_at', place ? Date.now() : null)
  }
  if (input.seriesName !== undefined) {
    add('series_id', await resolveSeriesId(c.env.DB, userId, input.seriesName))
  }
  if (input.volumeNumber !== undefined)
    add('volume_number', normalizeBookText(input.volumeNumber))
  if (input.label !== undefined) add('label', normalizeBookText(input.label))
  if (input.labelNumber !== undefined)
    add('label_number', normalizeLabelNumber(input.labelNumber))
  if (input.language !== undefined) add('language', input.language)
  if (input.edition !== undefined)
    add('edition', normalizeBookText(input.edition))
  if (title !== undefined) add('title', title)
  if (input.subtitle !== undefined)
    add('subtitle', normalizeTitleText(input.subtitle))
  if (input.publisher !== undefined)
    add('publisher', normalizePublisher(input.publisher))
  if (input.publishedDate !== undefined)
    add('published_date', normalizePublishedDate(input.publishedDate))
  if (input.description !== undefined) add('description', input.description)
  const readingNote =
    input.readingNote === undefined
      ? undefined
      : input.readingNote?.trim()
        ? input.readingNote
        : null
  if (readingNote !== undefined && input.readingNoteBase === undefined)
    add('reading_note', readingNote)
  if (readingNote !== undefined && input.readingNoteBase !== undefined) {
    // Saved only over the note it was written on: another tab or device
    // may have saved a newer one, which must not be lost without a word.
    const base = input.readingNoteBase?.trim() ? input.readingNoteBase : null
    const result = await c.env.DB.prepare(
      `UPDATE book SET reading_note = ?, updated_at = ?
       WHERE id = ? AND user_id = ? AND reading_note IS ?`,
    )
      .bind(readingNote, Date.now(), id, userId, base)
      .run()
    if (!result.meta.changes) {
      const current = await c.env.DB.prepare(
        'SELECT reading_note FROM book WHERE id = ? AND user_id = ?',
      )
        .bind(id, userId)
        .first<{ reading_note: string | null }>()
      return c.json(
        {
          error: 'The reading note was changed elsewhere',
          readingNote: current?.reading_note ?? null,
        },
        409,
      )
    }
  }
  if (input.coverImageUrl !== undefined)
    add('cover_image_url', input.coverImageUrl)
  if (
    input.coverApproved === undefined &&
    input.coverImageUrl !== undefined &&
    input.coverImageUrl !== existing.cover_image_url
  ) {
    // A new cover is judged afresh, even if it later goes back to the old one.
    add('cover_approved_url', null)
  }
  if (input.coverApproved !== undefined) {
    // Approves the cover as it is after this change.
    const cover =
      input.coverImageUrl !== undefined
        ? input.coverImageUrl
        : existing.cover_image_url
    add('cover_approved_url', input.coverApproved ? cover : null)
  }
  if (input.metadataSource !== undefined) {
    add('metadata_source', input.metadataSource)
    add(
      'metadata_updated_at',
      input.metadataSource === 'manual' ? null : Date.now(),
    )
  }
  if (input.metadataSourceId !== undefined)
    add('metadata_source_id', input.metadataSourceId)
  if (input.amazonUrl !== undefined) add('amazon_url', input.amazonUrl)
  if (input.amazonProductUrl !== undefined)
    add('amazon_product_url', input.amazonProductUrl)
  if (input.readingStatus !== undefined)
    add('reading_status', input.readingStatus)
  if (input.genres !== undefined)
    add('genres', JSON.stringify(normalizeGenres(input.genres)))
  if (input.rating !== undefined) {
    add('rating_tenths', toTenths(input.rating))
  } else if (
    !canRate(existing.reading_status) &&
    canRate(nextStatus) &&
    existing.rating_tenths == null &&
    (input.genres
      ? normalizeGenres(input.genres)
      : parseGenres(existing.genres)
    ).includes('manga') &&
    existing.series_id &&
    input.seriesName === undefined
  ) {
    // A manga volume that has just been read takes the series' rating.
    add(
      'rating_tenths',
      await seriesRatingTenths(c.env.DB, userId, existing.series_id, id),
    )
  }

  const statements = [
    c.env.DB.prepare(
      `UPDATE book SET ${setters.join(', ')} WHERE id = ? AND user_id = ?`,
    ).bind(...values, id, userId),
  ]
  if (newCopyPrice?.price != null) {
    // Only copies bought new whose price is empty or still the old code's
    // price; a price typed by hand stays.
    statements.push(
      c.env.DB.prepare(
        `UPDATE book_copy SET purchase_price = ?, updated_at = ?
         WHERE book_id = ? AND acquisition_condition = 'new'
           AND price_status IS NULL
           AND (purchase_price IS NULL OR purchase_price = ?)`,
      ).bind(newCopyPrice.price, Date.now(), id, newCopyPrice.previous ?? -1),
    )
  }
  if (input.purchasePrice !== undefined) {
    // After the price code's update, so a price set here wins.
    const { price, status } = priceColumns(input.purchasePrice)
    statements.push(
      c.env.DB.prepare(
        `UPDATE book_copy SET purchase_price = ?, price_status = ?, updated_at = ?
         WHERE book_id = ?`,
      ).bind(price, status, Date.now(), id),
    )
  }
  if (input.locationName !== undefined) {
    const locationId = await resolveLocationId(
      c.env.DB,
      userId,
      input.locationName,
    )
    statements.push(
      c.env.DB.prepare(
        'UPDATE book_copy SET location_id = ?, updated_at = ? WHERE book_id = ?',
      ).bind(locationId, Date.now(), id),
    )
  }
  if (input.authors !== undefined) {
    statements.push(
      c.env.DB.prepare('DELETE FROM book_author WHERE book_id = ?').bind(id),
      ...normalizeContributors(input.authors).map((author, position) =>
        c.env.DB.prepare(
          'INSERT INTO book_author (book_id, position, name, role) VALUES (?, ?, ?, ?)',
        ).bind(id, position, author.name, author.role),
      ),
    )
  }
  if (input.tags !== undefined) {
    const tagIds = await resolveTagIds(c.env.DB, userId, input.tags)
    statements.push(
      c.env.DB.prepare(
        'DELETE FROM book_tag_assignment WHERE book_id = ?',
      ).bind(id),
      ...tagIds.map((tagId) =>
        c.env.DB.prepare(
          'INSERT INTO book_tag_assignment (book_id, tag_id) VALUES (?, ?)',
        ).bind(id, tagId),
      ),
    )
  }
  await c.env.DB.batch(statements)
  const updated = await loadBook(c.env.DB, userId, id)
  if (!updated) throw new Error('Updated book could not be loaded')
  return c.json(updated, 200)
})

/**
 * Settings applied to many books at once. Each field left out stays as it
 * is; null (or an empty name) clears it. Tags are added, never replaced.
 */
const bulkChangesSchema = z
  .object({
    locationName: z.string().trim().max(100).nullable(),
    temporaryLocation: z.string().trim().max(100).nullable(),
    publisher: z.string().trim().max(300).nullable(),
    label: z.string().trim().max(300).nullable(),
    seriesName: z.string().trim().max(300).nullable(),
    readingStatus: readingStatusSchema,
    addTags: z.array(z.string().trim().min(1).max(100)).min(1).max(30),
    /** For every copy (see `purchasePriceSchema`). */
    purchasePrice: purchasePriceSchema,
    /** Judges each book's current cover good, or takes that back. */
    coverApproved: z.boolean(),
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0)

const bulkUpdateRoute = createRoute({
  method: 'post',
  path: '/bulk',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            ids: z.array(z.string().min(1)).min(1).max(1000),
            changes: bulkChangesSchema,
          }),
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ updated: z.number().int() }),
        },
      },
      description: 'How many of the books were updated',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Invalid request',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
  },
})

booksApp.openapi(bulkUpdateRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const { ids, changes } = c.req.valid('json')
  const db = c.env.DB
  const now = Date.now()
  // The ids travel as one JSON value: D1 allows only 100 bound parameters,
  // and only the user's own books are touched.
  const idsJson = JSON.stringify([...new Set(ids)])
  const own =
    'SELECT id FROM book WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))'
  const setters = ['updated_at = ?']
  const values: (number | string | null)[] = [now]
  const add = (column: string, value: number | string | null) => {
    setters.push(`${column} = ?`)
    values.push(value)
  }
  if (changes.temporaryLocation !== undefined) {
    const place = normalizeBookText(changes.temporaryLocation)
    add('temporary_location', place)
    add('temporary_location_at', place ? now : null)
  }
  if (changes.publisher !== undefined)
    add('publisher', normalizePublisher(changes.publisher))
  if (changes.label !== undefined)
    add('label', normalizeBookText(changes.label))
  if (changes.seriesName !== undefined)
    add('series_id', await resolveSeriesId(db, userId, changes.seriesName))
  if (changes.readingStatus !== undefined)
    add('reading_status', changes.readingStatus)
  if (changes.coverApproved !== undefined) {
    setters.push(
      changes.coverApproved
        ? 'cover_approved_url = cover_image_url'
        : 'cover_approved_url = NULL',
    )
  }

  const statements = [
    db
      .prepare(
        `UPDATE book SET ${setters.join(', ')}
         WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))`,
      )
      .bind(...values, userId, idsJson),
  ]
  if (changes.locationName !== undefined) {
    const locationId = await resolveLocationId(db, userId, changes.locationName)
    statements.push(
      db
        .prepare(
          `UPDATE book_copy SET location_id = ?, updated_at = ?
           WHERE book_id IN (${own})`,
        )
        .bind(locationId, now, userId, idsJson),
    )
  }
  if (changes.purchasePrice !== undefined) {
    const { price, status } = priceColumns(changes.purchasePrice)
    statements.push(
      db
        .prepare(
          `UPDATE book_copy SET purchase_price = ?, price_status = ?, updated_at = ?
           WHERE book_id IN (${own})`,
        )
        .bind(price, status, now, userId, idsJson),
    )
  }
  if (changes.addTags) {
    const tagIds = await resolveTagIds(db, userId, changes.addTags)
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO book_tag_assignment (book_id, tag_id)
           SELECT b.id, t.value FROM (${own}) b, json_each(?) t`,
        )
        .bind(userId, idsJson, JSON.stringify(tagIds)),
    )
  }
  const [result] = await db.batch(statements)
  return c.json({ updated: result.meta.changes }, 200)
})

const addTagsRoute = createRoute({
  method: 'post',
  path: '/{id}/tags',
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            tags: z.array(z.string().trim().min(1).max(100)).min(1).max(30),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: bookSchema } },
      description:
        'The tags were added; tags the book already has, even ones added elsewhere since, stay',
    },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    404: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Not found',
    },
  },
})

booksApp.openapi(addTagsRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const id = c.req.valid('param').id
  const owned = await c.env.DB.prepare(
    'SELECT id FROM book WHERE id = ? AND user_id = ?',
  )
    .bind(id, userId)
    .first()
  if (!owned) return c.json({ error: 'Not found' }, 404)
  const tagIds = await resolveTagIds(c.env.DB, userId, c.req.valid('json').tags)
  await c.env.DB.batch([
    // Unlike PATCH, nothing is deleted: a stale page cannot drop tags.
    ...tagIds.map((tagId) =>
      c.env.DB.prepare(
        'INSERT OR IGNORE INTO book_tag_assignment (book_id, tag_id) VALUES (?, ?)',
      ).bind(id, tagId),
    ),
    c.env.DB.prepare(
      'UPDATE book SET updated_at = ? WHERE id = ? AND user_id = ?',
    ).bind(Date.now(), id, userId),
  ])
  const updated = await loadBook(c.env.DB, userId, id)
  if (!updated) throw new Error('Updated book could not be loaded')
  return c.json(updated, 200)
})

const deleteBookRoute = createRoute({
  method: 'delete',
  path: '/{id}',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    204: { description: 'Deleted' },
    401: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Unauthorized',
    },
    404: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Not found',
    },
  },
})

booksApp.openapi(deleteBookRoute, async (c) => {
  const userId = await getUserId(c.req.raw.headers, c.env)
  if (!userId) return c.json({ error: 'Unauthorized' }, 401)
  const result = await c.env.DB.prepare(
    'DELETE FROM book WHERE id = ? AND user_id = ?',
  )
    .bind(c.req.valid('param').id, userId)
    .run()
  return result.meta.changes > 0
    ? c.body(null, 204)
    : c.json({ error: 'Not found' }, 404)
})
