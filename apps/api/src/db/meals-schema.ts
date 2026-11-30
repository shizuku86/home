import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

const fields = () => ({
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  amount: integer('amount').notNull(),
  recordedOn: text('recorded_on').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
export const mealRecord = sqliteTable('meal_record', fields(), (table) => [
  index('meal_record_user_date_idx').on(table.userId, table.recordedOn),
  check(
    'meal_record_amount_check',
    sql`${table.amount} >= 0 AND ${table.amount} <= 100000000`,
  ),
])
export const cookingRecord = sqliteTable(
  'cooking_record',
  {
    ...fields(),
    recipe: text('recipe').notNull(),
    timesEaten: integer('times_eaten').notNull(),
  },
  (table) => [
    index('cooking_record_user_date_idx').on(table.userId, table.recordedOn),
    check(
      'cooking_record_amount_check',
      sql`${table.amount} >= 0 AND ${table.amount} <= 100000000`,
    ),
    check(
      'cooking_record_times_check',
      sql`${table.timesEaten} >= 0 AND ${table.timesEaten} <= 100000`,
    ),
  ],
)

/**
 * A photo of a meal or cooking record. The image itself is in the private
 * R2 bucket (MEDIA) under `object_key`; this row says whose it is.
 */
export const recordPhoto = sqliteTable(
  'record_photo',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recordKind: text('record_kind', { enum: ['meal', 'cooking'] }).notNull(),
    recordId: text('record_id').notNull(),
    objectKey: text('object_key').notNull().unique(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('record_photo_record_idx').on(
      table.userId,
      table.recordKind,
      table.recordId,
    ),
  ],
)
