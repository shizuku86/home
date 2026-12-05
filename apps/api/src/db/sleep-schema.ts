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

/**
 * When a sleep day begins (local hour; 5 means 05:00 to 04:59), and whether
 * the app asks for the day's record until there is one.
 */
export const sleepSetting = sqliteTable(
  'sleep_setting',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    dayStartHour: integer('day_start_hour').notNull().default(5),
    prompt: integer('prompt', { mode: 'boolean' }).notNull().default(true),
    /** After おやすみ, nothing else can be used until おはよう. */
    bedtimeLock: integer('bedtime_lock', { mode: 'boolean' })
      .notNull()
      .default(false),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    check(
      'sleep_setting_hour_check',
      sql`${table.dayStartHour} BETWEEN 0 AND 23`,
    ),
  ],
)

/**
 * Users whose sleep records moved to encrypted storage (docs/e2ee-design.md
 * stage 6): the plaintext records API refuses them from then on.
 */
export const sleepSealed = sqliteTable('sleep_sealed', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** The audience the records went to, should the vault not say (yet). */
  audienceId: text('audience_id').notNull(),
  sealedAt: integer('sealed_at').notNull(),
})
