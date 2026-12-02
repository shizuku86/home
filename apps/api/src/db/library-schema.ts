import { relations, sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

import type { bookGenres } from '../../../shared/book-classification'
import { readingStatuses } from '../../../shared/book-classification'

import { user } from './auth-schema'

const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
}

export const libraryLocation = sqliteTable(
  'library_location',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('library_location_user_name_unique').on(
      table.userId,
      table.name,
    ),
    index('library_location_user_idx').on(table.userId),
  ],
)

export const bookSeries = sqliteTable(
  'book_series',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('book_series_user_name_unique').on(table.userId, table.name),
    index('book_series_user_idx').on(table.userId),
  ],
)

export const bookTag = sqliteTable(
  'book_tag',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('book_tag_user_name_unique').on(table.userId, table.name),
    index('book_tag_user_idx').on(table.userId),
  ],
)

export const book = sqliteTable(
  'book',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    isbn13: text('isbn13'),
    priceCode: text('price_code'),
    cCode: text('c_code'),
    listPriceExTax: integer('list_price_ex_tax'),
    seriesId: text('series_id').references(() => bookSeries.id, {
      onDelete: 'set null',
    }),
    volumeNumber: text('volume_number'),
    /** The imprint the book is published in, such as `角川文庫`. */
    label: text('label'),
    /** The book's number within its label, such as `す-12-01`. */
    labelNumber: text('label_number'),
    /** Where the book is for now (鞄の中), apart from its usual place. */
    temporaryLocation: text('temporary_location'),
    temporaryLocationAt: integer('temporary_location_at'),
    language: text('language', { enum: ['ja', 'ko', 'en', 'other'] })
      .default('ja')
      .notNull(),
    legacyCategory: text('category'),
    edition: text('edition'),
    readingStatus: text('reading_status', { enum: readingStatuses })
      .default('unread')
      .notNull(),
    /**
     * Every genre the book belongs to, such as `["novel","light_novel"]`, as
     * a JSON array in `bookGenres` order.
     */
    genres: text('genres', { mode: 'json' })
      .$type<(typeof bookGenres)[number][]>()
      .default(sql`'[]'`)
      .notNull(),
    /**
     * The owner's score in tenths, 10 (1.0) to 50 (5.0); manga usually share
     * one per series. Hidden while the book is 積読.
     */
    ratingTenths: integer('rating_tenths'),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    publisher: text('publisher'),
    publishedDate: text('published_date'),
    /** The book's summary, usually filled in from the catalog. */
    description: text('description'),
    /** The reader's own notes, in Markdown. */
    readingNote: text('reading_note'),
    coverImageUrl: text('cover_image_url'),
    /**
     * The cover the user judged good, by its URL: the cover counts as good
     * only while it is still this one, so a new image is judged again.
     */
    coverApprovedUrl: text('cover_approved_url'),
    metadataSource: text('metadata_source', {
      enum: ['manual', 'openbd', 'ndl', 'google_books'],
    })
      .default('manual')
      .notNull(),
    metadataSourceId: text('metadata_source_id'),
    metadataUpdatedAt: integer('metadata_updated_at', {
      mode: 'timestamp_ms',
    }),
    amazonUrl: text('amazon_url'),
    amazonProductUrl: text('amazon_product_url'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('book_user_isbn13_unique').on(table.userId, table.isbn13),
    index('book_user_title_idx').on(table.userId, table.title),
    index('book_series_idx').on(table.seriesId),
  ],
)

export const bookTagAssignment = sqliteTable(
  'book_tag_assignment',
  {
    bookId: text('book_id')
      .notNull()
      .references(() => book.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => bookTag.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.bookId, table.tagId] }),
    index('book_tag_assignment_tag_idx').on(table.tagId),
  ],
)

export const bookAuthor = sqliteTable(
  'book_author',
  {
    bookId: text('book_id')
      .notNull()
      .references(() => book.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    role: text('role'),
  },
  (table) => [
    primaryKey({ columns: [table.bookId, table.position] }),
    index('book_author_name_idx').on(table.name),
  ],
)

export const bookCopy = sqliteTable(
  'book_copy',
  {
    id: text('id').primaryKey(),
    bookId: text('book_id')
      .notNull()
      .references(() => book.id, { onDelete: 'cascade' }),
    locationId: text('location_id').references(() => libraryLocation.id, {
      onDelete: 'set null',
    }),
    format: text('format', { enum: ['paper', 'ebook', 'audiobook'] })
      .default('paper')
      .notNull(),
    quantity: integer('quantity').default(1).notNull(),
    status: text('status', { enum: ['owned', 'loaned', 'removed'] })
      .default('owned')
      .notNull(),
    acquisitionCondition: text('acquisition_condition', {
      enum: ['unknown', 'new', 'used'],
    })
      .default('unknown')
      .notNull(),
    purchasePrice: integer('purchase_price'),
    /**
     * Why there is no price: `none` had none at all (a gift, a school
     * textbook), `unknown` cost something no one remembers. Null with no
     * price means it is still to be entered.
     */
    priceStatus: text('price_status', { enum: ['none', 'unknown'] }),
    acquiredDate: text('acquired_date'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('book_copy_book_idx').on(table.bookId),
    index('book_copy_location_idx').on(table.locationId),
  ],
)

export const bookRelations = relations(book, ({ many, one }) => ({
  authors: many(bookAuthor),
  copies: many(bookCopy),
  tagAssignments: many(bookTagAssignment),
  series: one(bookSeries, {
    fields: [book.seriesId],
    references: [bookSeries.id],
  }),
}))

export const bookSeriesRelations = relations(bookSeries, ({ many }) => ({
  books: many(book),
}))

export const bookTagRelations = relations(bookTag, ({ many }) => ({
  assignments: many(bookTagAssignment),
}))

export const bookTagAssignmentRelations = relations(
  bookTagAssignment,
  ({ one }) => ({
    book: one(book, {
      fields: [bookTagAssignment.bookId],
      references: [book.id],
    }),
    tag: one(bookTag, {
      fields: [bookTagAssignment.tagId],
      references: [bookTag.id],
    }),
  }),
)

export const bookAuthorRelations = relations(bookAuthor, ({ one }) => ({
  book: one(book, { fields: [bookAuthor.bookId], references: [book.id] }),
}))

export const bookCopyRelations = relations(bookCopy, ({ one }) => ({
  book: one(book, { fields: [bookCopy.bookId], references: [book.id] }),
  location: one(libraryLocation, {
    fields: [bookCopy.locationId],
    references: [libraryLocation.id],
  }),
}))

/**
 * A counter per user, raised by every change to their books. Reads of the
 * library compare it (as an ETag) and answer 304 when nothing changed, so a
 * visit with the list already in the browser reads one row, not thousands.
 */
export const libraryRevision = sqliteTable('library_revision', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull(),
})

/**
 * Users whose library moved to encrypted storage (docs/e2ee-design.md
 * stage 4). The plaintext books API refuses them, so a page left open from
 * before the move cannot write books the user no longer sees.
 */
export const librarySealed = sqliteTable('library_sealed', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** The audience the books went to, should the vault not say (yet). */
  audienceId: text('audience_id').notNull(),
  sealedAt: integer('sealed_at').notNull(),
})
