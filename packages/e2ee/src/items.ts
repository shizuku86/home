import { aeadDecrypt, aeadEncrypt } from './aead'
import { encode } from './canonical'
import { deriveSubkey } from './keys'
import {
  ItemState,
  itemContentSchema,
  itemRowSchema,
  itemWrapSchema,
} from './schemas'
import type { ItemKind } from './schemas'
import { CryptoFormatError } from './sodium'
import type { Sodium } from './sodium'
import { decodeText, encodeText } from './text'

// Encrypted items (docs/e2ee-design.md 4.5, A.2, A.6). An item's data key
// encrypts its content; the data key is wrapped by a key derived from the audience key of one epoch. The content's
// associated data holds only what rewrapping never changes, so moving an
// item to another audience or epoch rewraps without touching the content.

type ItemKindCode = (typeof ItemKind)[keyof typeof ItemKind]
export type ItemStateCode = (typeof ItemState)[keyof typeof ItemState]

/** Where an item sits and which content it holds (A.2 `item-wrap`). */
export interface ItemPlacement {
  itemId: Uint8Array
  ownerId: Uint8Array
  kind: ItemKindCode
  state: ItemStateCode
  audienceId: Uint8Array
  epoch: bigint
  version: bigint
  contentId: Uint8Array
}

/** An `item` row as stored: the placement and both ciphertexts. */
export interface ItemRow extends ItemPlacement {
  wrapNonce: Uint8Array
  /** The data key under AEAD: 32 bytes of key and a 16-byte tag. */
  wrappedDataKey: Uint8Array
  contentNonce: Uint8Array
  ciphertext: Uint8Array
}

function placementRecord(p: ItemPlacement) {
  return {
    itemId: p.itemId,
    ownerId: p.ownerId,
    kind: p.kind,
    state: p.state,
    audienceId: p.audienceId,
    epoch: p.epoch,
    version: p.version,
    contentId: p.contentId,
  }
}

function contentAd(p: ItemPlacement) {
  return encode(itemContentSchema, {
    itemId: p.itemId,
    ownerId: p.ownerId,
    kind: p.kind,
    state: p.state,
    contentId: p.contentId,
  })
}

/** A new random 32-byte audience key (one epoch of an audience, 3章). */
export function newAudienceKey(sodium: Sodium): Uint8Array {
  return sodium.randombytes_buf(32)
}

/** A new random 16-byte ID (items, audiences, contents). */
export function newId(sodium: Sodium): Uint8Array {
  return sodium.randombytes_buf(16)
}

/**
 * Encrypts content under a new data key and a new content ID (every write,
 * 4.6 event 8). A tombstone (A.6) is the state `deleted` with empty content.
 */
export function sealItem(
  sodium: Sodium,
  audienceKey: Uint8Array,
  placement: Omit<ItemPlacement, 'contentId'>,
  json: string,
): ItemRow {
  if (placement.state === ItemState.deleted && json !== '')
    throw new CryptoFormatError('a tombstone has no content')
  const full: ItemPlacement = { ...placement, contentId: newId(sodium) }
  const dataKey = sodium.randombytes_buf(32)
  const content = aeadEncrypt(
    sodium,
    dataKey,
    encodeText(json),
    contentAd(full),
  )
  const wrap = aeadEncrypt(
    sodium,
    deriveSubkey(sodium, audienceKey, 'audienceWrap'),
    dataKey,
    encode(itemWrapSchema, placementRecord(full)),
  )
  return {
    ...full,
    wrapNonce: wrap.nonce,
    wrappedDataKey: wrap.ciphertext,
    contentNonce: content.nonce,
    ciphertext: content.ciphertext,
  }
}

function openDataKey(sodium: Sodium, audienceKey: Uint8Array, row: ItemRow) {
  if (row.wrappedDataKey.length !== 48)
    throw new CryptoFormatError('wrapped data key must be 48 bytes')
  return aeadDecrypt(
    sodium,
    deriveSubkey(sodium, audienceKey, 'audienceWrap'),
    row.wrappedDataKey,
    encode(itemWrapSchema, placementRecord(row)),
    row.wrapNonce,
  )
}

/**
 * Opens an item with the audience key of its epoch. Both AEADs bind the
 * placement and content IDs, so a row moved to another item, owner, kind,
 * state, audience, epoch or version fails here.
 */
export function openItem(
  sodium: Sodium,
  audienceKey: Uint8Array,
  row: ItemRow,
): string {
  const dataKey = openDataKey(sodium, audienceKey, row)
  const plain = aeadDecrypt(
    sodium,
    dataKey,
    row.ciphertext,
    contentAd(row),
    row.contentNonce,
  )
  const json = decodeText(plain)
  if (row.state === ItemState.deleted && json !== '')
    throw new CryptoFormatError('a tombstone has no content')
  return json
}

/**
 * Wraps the same data key for a new placement (another audience, epoch or
 * version) with a fresh nonce; the content stays as it is (4.6 event 2).
 * Never use it where readers must lose access (4.6 events 3 to 7c).
 */
export function rewrapItem(
  sodium: Sodium,
  from: { audienceKey: Uint8Array; row: ItemRow },
  to: {
    audienceKey: Uint8Array
    audienceId: Uint8Array
    epoch: bigint
    version: bigint
  },
): ItemRow {
  const dataKey = openDataKey(sodium, from.audienceKey, from.row)
  const placement: ItemPlacement = {
    ...placementRecord(from.row),
    audienceId: to.audienceId,
    epoch: to.epoch,
    version: to.version,
  }
  const wrap = aeadEncrypt(
    sodium,
    deriveSubkey(sodium, to.audienceKey, 'audienceWrap'),
    dataKey,
    encode(itemWrapSchema, placementRecord(placement)),
  )
  return {
    ...from.row,
    ...placement,
    wrapNonce: wrap.nonce,
    wrappedDataKey: wrap.ciphertext,
  }
}

/** The row hash an index lists for an item (A.2 `item-row`). */
export function itemRowHash(sodium: Sodium, row: ItemRow): Uint8Array {
  return sodium.crypto_generichash(
    32,
    encode(itemRowSchema, {
      ...placementRecord(row),
      wrapNonce: row.wrapNonce,
      wrappedDataKey: row.wrappedDataKey,
      contentNonce: row.contentNonce,
      contentHash: sodium.crypto_generichash(32, row.ciphertext, null),
    }),
    null,
  )
}
