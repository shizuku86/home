import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

/**
 * How many questions each user asked the AI on a day (docs/consult.md):
 * only the count, to keep the cost within its limits. What was asked,
 * sent and answered is never kept.
 */
export const consultUsage = sqliteTable(
  'consult_usage',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The day in Japan, as `2026-12-27`. */
    day: text('day').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.userId] })],
)
