import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'
import { persona } from './sealed-schema'

// End-to-end encryption keys (docs/e2ee-design.md 5章). The server stores
// public keys and opaque ciphertext only: byte strings are unpadded
// base64url text and versions are decimal integers. It cannot read or
// change any secret, and its checks here are defence in depth.

/**
 * Public keys per key version, with the self-signed certificate (A.2
 * user-key). Keys belong to a persona (docs/accounts-design.md 3.2): the
 * column keeps its name, and the first persona has the user's own ID.
 */
export const userKey = sqliteTable(
  'user_key',
  {
    userId: text('user_id')
      .notNull()
      .references(() => persona.id, { onDelete: 'cascade' }),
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

/**
 * Invites (4.1) and verification links (4.2). The browser that creates one
 * keeps the secret `s` in its vault; the server stores only an HMAC of the
 * one-time code and, once used, who used it and their `proof`.
 */
export const invite = sqliteTable(
  'invite',
  {
    id: text('id').primaryKey(),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // 1 = create an account, 2 = verify an existing account.
    kind: integer('kind').notNull(),
    codeHmac: text('code_hmac').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    failedAttempts: integer('failed_attempts').notNull().default(0),
    usedAt: integer('used_at', { mode: 'timestamp_ms' }),
    usedBy: text('used_by').references(() => user.id, { onDelete: 'cascade' }),
    proofKeyVersion: integer('proof_key_version'),
    proof: text('proof'),
  },
  (table) => [index('invite_inviter_idx').on(table.inviterId)],
)

/**
 * Users whose login password is sent as the derived value (2.5), not as
 * the password itself. Only a hint for the login form, which otherwise
 * would have to send the password too, to find out.
 */
export const loginDerived = sqliteTable('login_derived', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  derivedAt: integer('derived_at').notNull(),
})

/**
 * The account keys wrapped by a passkey's PRF output (docs/e2ee-design.md
 * 2.6), one row per passkey. Opaque to the server: only the authenticator
 * can give the key to open it.
 */
export const passkeyUnlock = sqliteTable(
  'passkey_unlock',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    credentialId: text('credential_id').notNull(),
    keyVersion: integer('key_version').notNull(),
    nonce: text('nonce').notNull(),
    ciphertext: text('ciphertext').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.credentialId] })],
)
