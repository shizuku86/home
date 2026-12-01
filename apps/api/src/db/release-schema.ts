// Tables of the removed new-release feature (docs/e2ee-design.md stage 0).
// Nothing reads or writes them any more; they stay until deleting their data
// is approved, and are then dropped by a new migration.
import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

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

/**
 * What to watch for new releases. `auto` rows are created from the library
 * (series of comics, authors of novels, …); turning one off keeps the row so it
 * is not recreated. `manual` rows are added by the user.
 */
export const releaseWatch = sqliteTable(
  'release_watch',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['series', 'author', 'keyword'] }).notNull(),
    query: text('query').notNull(),
    origin: text('origin', { enum: ['auto', 'manual'] }).notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).default(true).notNull(),
    lastCheckedAt: integer('last_checked_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('release_watch_user_kind_query_unique').on(
      table.userId,
      table.kind,
      table.query,
    ),
    index('release_watch_user_idx').on(table.userId),
  ],
)

/**
 * Per-user Google Books budget for release checks: searches used on `day`
 * (UTC date) and the last manual check, to throttle the 「今すぐ確認」 button.
 */
export const releaseCheck = sqliteTable('release_check', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  day: text('day').notNull(),
  searches: integer('searches').default(0).notNull(),
  lastManualAt: integer('last_manual_at').default(0).notNull(),
})

/** A new or upcoming book found for a watch. One row per user and ISBN. */
export const releaseItem = sqliteTable(
  'release_item',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    watchId: text('watch_id').references(() => releaseWatch.id, {
      onDelete: 'set null',
    }),
    isbn13: text('isbn13').notNull(),
    title: text('title').notNull(),
    authors: text('authors'),
    publisher: text('publisher'),
    publishedDate: text('published_date'),
    coverImageUrl: text('cover_image_url'),
    status: text('status', { enum: ['new', 'seen', 'dismissed'] })
      .default('new')
      .notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('release_item_user_isbn_unique').on(table.userId, table.isbn13),
    index('release_item_user_status_idx').on(table.userId, table.status),
  ],
)
