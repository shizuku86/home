import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

export const sleepRecord = sqliteTable(
  'sleep_record',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    sleptAt: text('slept_at'),
    wokeAt: text('woke_at'),
    sourceId: text('source_id').unique(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('sleep_record_user_date_idx').on(table.userId, table.sleptAt),
    check(
      'sleep_record_time_check',
      sql`(${table.sleptAt} IS NOT NULL OR ${table.wokeAt} IS NOT NULL) AND (${table.sleptAt} IS NULL OR ${table.wokeAt} IS NULL OR ${table.wokeAt} > ${table.sleptAt})`,
    ),
  ],
)
