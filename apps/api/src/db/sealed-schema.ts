import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

// Audiences and encrypted items (docs/e2ee-design.md 4.4, 4.5, 5章). The
// server stores ciphertext, signatures and the owner's statements without
// being able to read or forge them. The plain columns (versions, epochs,
// owner) only drive access control and optimistic locking (5.1, 8.5); the
// browsers check the signed copies.

/** An audience and the owner's latest signed statement (A.2 `audience`). */
export const audience = sqliteTable(
  'audience',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /**
     * The persona whose audience it is (docs/accounts-design.md 7.2): the
     * ID signed into statements and shown to others. The owner's own
     * audience belongs to the first persona, which has the user's ID. Set
     * from `owner_id` by a trigger when left out.
     */
    personaId: text('persona_id').references(
      (): AnySQLiteColumn => persona.id,
      {
        onDelete: 'cascade',
      },
    ),
    version: integer('version').notNull(),
    writeEpoch: integer('write_epoch').notNull(),
    // The readable epochs, comma separated (one, or two while rotating).
    readableEpochs: text('readable_epochs').notNull(),
    statement: text('statement').notNull(),
    signature: text('signature').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('audience_owner_idx').on(table.ownerId),
    index('audience_persona_idx').on(table.personaId),
  ],
)

/** An audience key of one epoch, sealed for one member (A.2 `audience-key`). */
export const audienceMember = sqliteTable(
  'audience_member',
  {
    audienceId: text('audience_id')
      .notNull()
      .references(() => audience.id, { onDelete: 'cascade' }),
    epoch: integer('epoch').notNull(),
    /** A persona (docs/accounts-design.md 6.1). */
    memberId: text('member_id')
      .notNull()
      .references((): AnySQLiteColumn => persona.id, { onDelete: 'cascade' }),
    wrappedKey: text('wrapped_key').notNull(),
    signature: text('signature').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.audienceId, table.epoch, table.memberId] }),
    index('audience_member_member_idx').on(table.memberId),
  ],
)

/**
 * An encrypted item (4.5). Named `sealed_item` because `tracked_item`
 * (日用品) already uses "items" in the API. Deletions are tombstones (A.6).
 */
export const sealedItem = sqliteTable(
  'sealed_item',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: integer('kind').notNull(),
    audienceId: text('audience_id')
      .notNull()
      .references(() => audience.id, { onDelete: 'cascade' }),
    epoch: integer('epoch').notNull(),
    version: integer('version').notNull(),
    state: integer('state').notNull(),
    contentId: text('content_id').notNull(),
    wrapNonce: text('wrap_nonce').notNull(),
    wrappedDataKey: text('wrapped_data_key').notNull(),
    contentNonce: text('content_nonce').notNull(),
    ciphertext: text('ciphertext').notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('sealed_item_audience_idx').on(table.audienceId)],
)

/** The owner's signed index of one audience epoch (4.5, A.2 `index`). */
export const ownerIndex = sqliteTable(
  'owner_index',
  {
    audienceId: text('audience_id')
      .notNull()
      .references(() => audience.id, { onDelete: 'cascade' }),
    epoch: integer('epoch').notNull(),
    version: integer('version').notNull(),
    nonce: text('nonce').notNull(),
    body: text('body').notNull(),
    signature: text('signature').notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.audienceId, table.epoch] })],
)

/**
 * Never holds a row. A write batch inserts NULL here when one of its
 * conditional statements changed nothing, which fails the NOT NULL check
 * and rolls the whole batch back: an item and its index change together
 * or not at all.
 */
export const writeGuard = sqliteTable('write_guard', {
  mustChange: integer('must_change').notNull(),
})

/**
 * Follows (docs/e2ee-design.md 4.9): `follower_id` asks to see
 * `followee_id`'s shelf; once the followee accepts, the followee's browser
 * adds the follower to its followers audience. 1 = asked, 2 = accepted.
 */
export const follow = sqliteTable(
  'follow',
  {
    // Personas, not users (docs/accounts-design.md 6.1).
    followerId: text('follower_id')
      .notNull()
      .references((): AnySQLiteColumn => persona.id, { onDelete: 'cascade' }),
    followeeId: text('followee_id')
      .notNull()
      .references((): AnySQLiteColumn => persona.id, { onDelete: 'cascade' }),
    status: integer('status').notNull(),
    createdAt: integer('created_at').notNull(),
    acceptedAt: integer('accepted_at'),
  },
  (table) => [
    primaryKey({ columns: [table.followerId, table.followeeId] }),
    index('follow_followee_idx').on(table.followeeId),
  ],
)

/**
 * A persona (顔, docs/accounts-design.md): what other users see of a
 * person, the display name, a short self-introduction and an icon. Not
 * encrypted: it is shown to everyone signed in (docs/e2ee-design.md 4.10).
 * A user has one or more; the first has the user's own ID (3.2), so the
 * keys, follows and audiences that name the user name it too. The icon
 * itself is in R2 (`icon_key`); `icon_version` changes with each new one.
 */
export const persona = sqliteTable(
  'persona',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** For URLs; never empty (migration 0047 refuses a missing one). */
    handle: text('handle').unique(),
    name: text('name').notNull(),
    bio: text('bio').notNull().default(''),
    iconKey: text('icon_key'),
    iconType: text('icon_type'),
    iconVersion: integer('icon_version').notNull().default(0),
    /** 1: followers it allowed only (鍵アカウント); 2: public (A3). */
    visibility: integer('visibility').notNull().default(1),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('persona_user_idx').on(table.userId)],
)

/**
 * A public persona's shelf (docs/accounts-design.md 4, A3): the books it
 * shows, in plain text, made by the owner's browser and replaced whole on
 * each sync. Anyone may read it; it goes when the persona stops being
 * public or is deleted.
 */
export const publicShelf = sqliteTable('public_shelf', {
  personaId: text('persona_id')
    .primaryKey()
    .references(() => persona.id, { onDelete: 'cascade' }),
  /** `{"shelf":1,"books":[...]}`, as checked by the API. */
  body: text('body').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

/**
 * Where each of a user's kinds of records is kept: the audience the
 * browser made for them (the books, the items, the meals and the sleep
 * records). The first one recorded stays, so two devices starting at once
 * end in the same place; the vault keeps the same, encrypted.
 */
export const sealedSpace = sqliteTable(
  'sealed_space',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    space: text('space', {
      enum: [
        'library',
        'items',
        'food',
        'sleep',
        'monologue',
        'quotes',
        'calendar',
      ],
    }).notNull(),
    audienceId: text('audience_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.space] })],
)
