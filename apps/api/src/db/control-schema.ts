import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

/**
 * Whether the user's devices are held (制御, docs/device-control.md): the
 * phone, the tablet and the PC are held or freed together. Plain, unlike
 * the records: the server tells the devices (a push to the phone), so it
 * has to read it. It says only "held since", nothing of what was done.
 */
export const deviceControl = sqliteTable('device_control', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  controlled: integer('controlled', { mode: 'boolean' }).notNull(),
  changedAt: integer('changed_at').notNull(),
})
