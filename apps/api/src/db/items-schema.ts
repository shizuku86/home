import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

import { user } from './auth-schema'

export const trackedItem = sqliteTable(
  'tracked_item',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category'),
    notes: text('notes'),
    startedAt: integer('started_at'),
    lifetimeDays: integer('lifetime_days'),
    expiresAt: integer('expires_at'),
    reminderLeadDays: integer('reminder_lead_days').notNull().default(0),
    status: text('status', { enum: ['active', 'consumed', 'discarded'] })
      .notNull()
      .default('active'),
    reminderAt: integer('reminder_at'),
    notifiedAt: integer('notified_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('tracked_item_user_due_idx').on(
      table.userId,
      table.status,
      table.notifiedAt,
      table.reminderAt,
    ),
  ],
)
