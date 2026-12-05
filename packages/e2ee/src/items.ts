import { decode, encode } from './canonical'
import { deriveSubkey, fingerprint } from './keys'
import {
  ItemState,
  KeyKind,
  audienceSchema,
  indexBodySchema,
  indexHeaderSchema,
  indexSignatureSchema,
  itemContentSchema,
  itemRowSchema,
  itemWrapSchema,
} from './schemas'
import { CryptoFormatError, equalBytes } from './sodium'
import type { Sodium } from './sodium'
import type { AudienceStatement } from './envelope'

// Encrypted items and the owner's signed index (docs/e2ee-design.md 4.5,
// A.2, A.6). An item's data key encrypts its content; the data key is
// wrapped by a key derived from the audience key of one epoch. The content's
// associated data holds only what rewrapping never changes, so moving an
// item to another audience or epoch rewraps without touching the content.

type ItemKindCode = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
type ItemStateCode = (typeof ItemState)[keyof typeof ItemState]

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

function aead(sodium: Sodium) {
  return {
    seal(key: Uint8Array, plain: Uint8Array, ad: Uint8Array) {
      const nonce = sodium.randombytes_buf(24)
      return {
        nonce,
        ciphertext: sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
          plain,
          ad,
          null,
          nonce,
          key,
        ),
      }
    },
    open(
      key: Uint8Array,
      ciphertext: Uint8Array,
      ad: Uint8Array,
      nonce: Uint8Array,
    ) {
      if (nonce.length !== 24)
        throw new CryptoFormatError('nonce must be 24 bytes')
      try {
        return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
          null,
          ciphertext,
          ad,
          nonce,
          key,
        )
      } catch {
        throw new CryptoFormatError('decryption failed')
      }
    },
  }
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
  const box = aead(sodium)
  const full: ItemPlacement = { ...placement, contentId: newId(sodium) }
  const dataKey = sodium.randombytes_buf(32)
  const content = box.seal(
    dataKey,
    new TextEncoder().encode(json),
    contentAd(full),
  )
  const wrap = box.seal(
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
  return aead(sodium).open(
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
  const plain = aead(sodium).open(
    dataKey,
    row.ciphertext,
    contentAd(row),
    row.contentNonce,
  )
  const json = new TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: false,
  }).decode(plain)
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
  const wrap = aead(sodium).seal(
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

// ---- The owner's index -------------------------------------------------------

export interface IndexHeader {
  ownerId: Uint8Array
  audienceId: Uint8Array
  epoch: bigint
  indexVersion: bigint
}

export interface IndexEntry {
  itemId: Uint8Array
  itemVersion: bigint
  state: ItemStateCode
  rowHash: Uint8Array
}

export interface SealedIndex {
  nonce: Uint8Array
  ciphertext: Uint8Array
  signature: Uint8Array
}

function signedIndexBytes(
  sodium: Sodium,
  header: IndexHeader,
  ciphertext: Uint8Array,
) {
  return encode(indexSignatureSchema, {
    ...header,
    bodyHash: sodium.crypto_generichash(32, ciphertext, null),
  })
}

/** Encrypts and signs one audience epoch's index (4.5). */
export function sealIndex(
  sodium: Sodium,
  audienceKey: Uint8Array,
  signingSecretKey: Uint8Array,
  header: IndexHeader,
  entries: readonly IndexEntry[],
): SealedIndex {
  const body = encode(indexBodySchema, {
    entries: entries.map((entry) => ({ ...entry })),
  })
  const sealed = aead(sodium).seal(
    deriveSubkey(sodium, audienceKey, 'audienceIndex'),
    body,
    encode(indexHeaderSchema, { ...header }),
  )
  return {
    ...sealed,
    signature: sodium.crypto_sign_detached(
      signedIndexBytes(sodium, header, sealed.ciphertext),
      signingSecretKey,
    ),
  }
}

/**
 * Checks the owner's signature with their pinned key, that the header is
 * the one expected, that it is not older than this device has seen (8.5),
 * then decrypts it.
 */
export function openIndex(
  sodium: Sodium,
  audienceKey: Uint8Array,
  ownerSigningPublicKey: Uint8Array,
  header: IndexHeader,
  minVersion: bigint,
  sealed: SealedIndex,
): IndexEntry[] {
  if (
    sealed.signature.length !== 64 ||
    !sodium.crypto_sign_verify_detached(
      sealed.signature,
      signedIndexBytes(sodium, header, sealed.ciphertext),
      ownerSigningPublicKey,
    )
  )
    throw new CryptoFormatError('index signature invalid')
  if (header.indexVersion < minVersion)
    throw new CryptoFormatError('index rolled back')
  const body = aead(sodium).open(
    deriveSubkey(sodium, audienceKey, 'audienceIndex'),
    sealed.ciphertext,
    encode(indexHeaderSchema, { ...header }),
    sealed.nonce,
  )
  return (decode(indexBodySchema, body) as unknown as { entries: IndexEntry[] })
    .entries
}

/**
 * Checks fetched rows against a verified index: every listed live item must
 * be there with the listed version and row hash, and nothing unlisted may
 * appear. Returns the problems found (empty when all match).
 */
export function checkAgainstIndex(
  sodium: Sodium,
  entries: readonly IndexEntry[],
  rows: readonly ItemRow[],
): { missing: Uint8Array[]; mismatched: Uint8Array[]; unlisted: Uint8Array[] } {
  const key = (id: Uint8Array) => sodium.to_hex(id)
  const listed = new Map(entries.map((entry) => [key(entry.itemId), entry]))
  const seen = new Set<string>()
  const mismatched: Uint8Array[] = []
  const unlisted: Uint8Array[] = []
  for (const row of rows) {
    const id = key(row.itemId)
    seen.add(id)
    const entry = listed.get(id)
    if (!entry) {
      unlisted.push(row.itemId)
      continue
    }
    if (
      entry.itemVersion !== row.version ||
      entry.state !== row.state ||
      !equalBytes(entry.rowHash, itemRowHash(sodium, row))
    )
      mismatched.push(row.itemId)
  }
  const missing = entries
    .filter((entry) => !seen.has(key(entry.itemId)))
    .map((entry) => entry.itemId)
  return { missing, mismatched, unlisted }
}

// ---- Audience statements ------------------------------------------------------

/** The owner signs an audience statement (4.4). */
export function signAudienceStatement(
  sodium: Sodium,
  statement: AudienceStatement,
  ownerSigningPublicKey: Uint8Array,
  ownerSigningSecretKey: Uint8Array,
): Uint8Array {
  if (
    !equalBytes(
      statement.ownerSigningFingerprint,
      fingerprint(sodium, KeyKind.signing, ownerSigningPublicKey),
    )
  )
    throw new CryptoFormatError('statement names another owner key')
  if (!statement.readableEpochs.includes(statement.writeEpoch))
    throw new CryptoFormatError('write epoch is not readable')
  return sodium.crypto_sign_detached(
    encode(audienceSchema, { ...statement }),
    ownerSigningSecretKey,
  )
}

/** The canonical bytes of a statement, as stored and sent. */
export function encodeAudienceStatement(statement: AudienceStatement) {
  return encode(audienceSchema, { ...statement })
}

export function decodeAudienceStatement(bytes: Uint8Array): AudienceStatement {
  return decode(audienceSchema, bytes) as unknown as AudienceStatement
}
