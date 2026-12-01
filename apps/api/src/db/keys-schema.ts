import { primaryKey, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

// End-to-end encryption keys (docs/e2ee-design.md 5章). The server stores
// public keys and opaque ciphertext only: byte strings are unpadded
// base64url text and versions are decimal integers. It cannot read or
// change any secret, and its checks here are defence in depth.

/** Public keys per key version, with the self-signed certificate (A.2 user-key). */
export const userKey = sqliteTable(
  'user_key',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    keyVersion: integer('key_version').notNull(),
    signingPublicKey: text('signing_public').notNull(),
    receivingPublicKey: text('receiving_public').notNull(),
    certificateCreatedAt: integer('certificate_created_at').notNull(),
    signature: text('signature').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    replacedAt: integer('replaced_at', { mode: 'timestamp_ms' }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.keyVersion] })],
)

/** The account key bundle, wrapped by the master password or the recovery key (A.4). */
export const keyBundle = sqliteTable(
  'key_bundle',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    keyVersion: integer('key_version').notNull(),
    kind: integer('kind').notNull(),
    kdf: integer('kdf').notNull(),
    opslimit: integer('opslimit').notNull(),
    memlimit: integer('memlimit').notNull(),
    salt: text('salt').notNull(),
    nonce: text('nonce').notNull(),
    ciphertext: text('ciphertext').notNull(),
    // Raised on every replacement; a replacement must name the revision it
    // read, so two tabs cannot silently overwrite each other.
    revision: integer('revision').notNull().default(1),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.keyVersion, table.kind] }),
  ],
)

/** The vault only its owner reads (A.4). */
export const vault = sqliteTable('vault', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  keyVersion: integer('key_version').notNull(),
  version: integer('version').notNull(),
  nonce: text('nonce').notNull(),
  ciphertext: text('ciphertext').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
