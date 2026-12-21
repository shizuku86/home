import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

/**
 * The iPhones and iPads told when the devices' hold changes (APNs,
 * docs/device-control.md 4): the device token the app was given by Apple,
 * and whose devices it holds. A token belongs to one user, the last who
 * registered it; Apple refusing it (gone) deletes it.
 */
export const pushDevice = sqliteTable('push_device', {
  token: text('token').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  updatedAt: integer('updated_at').notNull(),
})
