import { aeadDecrypt, aeadEncrypt } from './aead'
import { decode, encode } from './canonical'
import { itemRowHash } from './items'
import type { ItemRow, ItemStateCode } from './items'
import { deriveSubkey } from './keys'
import {
  indexBodySchema,
  indexHeaderSchema,
  indexSignatureSchema,
} from './schemas'
import { CryptoFormatError, equalBytes } from './sodium'
import type { Sodium } from './sodium'

// The owner's signed index of one audience epoch (docs/e2ee-design.md 4.5,
// A.6): which items, at which versions and row hashes, the owner wrote.
// Readers check the rows the server serves against it.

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
  const sealed = aeadEncrypt(
    sodium,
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
  const body = aeadDecrypt(
    sodium,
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
