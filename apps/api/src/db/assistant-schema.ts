import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

/**
 * ChatGPT connected to a user's inbox (docs/food-inbox.md): made when the
 * user allows it, and with `connected_at` once ChatGPT took it up. A user
 * has one in use; deleting it ends its tokens.
 */
export const assistantGrant = sqliteTable(
  'assistant_grant',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The client and its address: a code is only for the pair it was for. */
    clientId: text('client_id').notNull(),
    redirectUri: text('redirect_uri').notNull(),
    createdAt: integer('created_at').notNull(),
    connectedAt: integer('connected_at'),
  },
  (table) => [index('assistant_grant_user_idx').on(table.userId)],
)

/** The codes and tokens of a grant; only their SHA-256 is kept. */
export const assistantToken = sqliteTable(
  'assistant_token',
  {
    hash: text('hash').primaryKey(),
    grantId: text('grant_id')
      .notNull()
      .references(() => assistantGrant.id, { onDelete: 'cascade' }),
    /** 'code', 'access' or 'refresh'. */
    kind: text('kind').notNull(),
    /** Of a code: the PKCE challenge (S256) its verifier must match. */
    challenge: text('challenge'),
    expiresAt: integer('expires_at').notNull(),
    /** When a code or a refresh token was first used. */
    usedAt: integer('used_at'),
  },
  (table) => [index('assistant_token_grant_idx').on(table.grantId)],
)
