import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

/**
 * The write-only key of a user's inbox (docs/food-inbox.md): what an
 * assistant such as ChatGPT is given to put foods in, and nothing more.
 * One per user; only its SHA-256 is kept, the key itself is shown once.
 */
export const inboxToken = sqliteTable(
  'inbox_token',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [uniqueIndex('inbox_token_hash_unique').on(table.tokenHash)],
)

/**
 * What was put in a user's inbox, sealed by the server to the user's
 * receiving key as soon as it came (a sealed box): from then on, only the
 * user's devices read it. They move it into the records and delete it.
 */
export const inboxItem = sqliteTable(
  'inbox_item',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /**
     * What it holds, 'food' or 'meal': a page open since before a kind was
     * added is not given it, as it would drop what it does not know.
     */
    kind: text('kind').notNull().default('food'),
    /** The version of the key it is sealed to. */
    keyVersion: integer('key_version').notNull(),
    /** The sealed box, unpadded base64url. */
    sealed: text('sealed').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('inbox_item_user_idx').on(table.userId, table.createdAt)],
)
