import { decode, encode } from './canonical'
import { fingerprint } from './keys'
import { KeyKind, audienceSchema } from './schemas'
import { CryptoFormatError, equalBytes } from './sodium'
import type { Sodium } from './sodium'

// The audience statement (docs/e2ee-design.md 4.4, A.2 `audience`): the
// owner's signed list of an audience's members and epochs. Everything a
// member accepts is checked against it.

/** An audience statement (A.2 `audience`) as decoded. */
export interface AudienceStatement {
  audienceId: Uint8Array
  ownerId: Uint8Array
  ownerSigningFingerprint: Uint8Array
  version: bigint
  writeEpoch: bigint
  readableEpochs: readonly bigint[]
  members: readonly {
    userId: Uint8Array
    signingFingerprint: Uint8Array
    receivingFingerprint: Uint8Array
  }[]
}

/** The current audience statement as served, with the owner's signature. */
export interface SignedAudienceStatement {
  statement: AudienceStatement
  signature: Uint8Array
  /** This device's checkpoint of the statement version (8.5). */
  minVersion: bigint
}

/** The canonical bytes of a statement, as signed, stored and sent. */
export function encodeAudienceStatement(statement: AudienceStatement) {
  return encode(audienceSchema, { ...statement })
}

export function decodeAudienceStatement(bytes: Uint8Array): AudienceStatement {
  return decode(audienceSchema, bytes) as unknown as AudienceStatement
}

/** The statement names `ownerSigningPublicKey` as its owner's key. */
function requireOwnerKey(
  sodium: Sodium,
  statement: AudienceStatement,
  ownerSigningPublicKey: Uint8Array,
) {
  if (
    !equalBytes(
      statement.ownerSigningFingerprint,
      fingerprint(sodium, KeyKind.signing, ownerSigningPublicKey),
    )
  )
    throw new CryptoFormatError('statement names another owner key')
}

/** The write epoch is one of the readable ones. */
function requireReadableWriteEpoch(statement: AudienceStatement) {
  if (!statement.readableEpochs.includes(statement.writeEpoch))
    throw new CryptoFormatError('write epoch is not readable')
}

/** The owner signs an audience statement (4.4). */
export function signAudienceStatement(
  sodium: Sodium,
  statement: AudienceStatement,
  ownerSigningPublicKey: Uint8Array,
  ownerSigningSecretKey: Uint8Array,
): Uint8Array {
  requireOwnerKey(sodium, statement, ownerSigningPublicKey)
  requireReadableWriteEpoch(statement)
  return sodium.crypto_sign_detached(
    encodeAudienceStatement(statement),
    ownerSigningSecretKey,
  )
}

/**
 * Checks an audience statement's signature with the owner's pinned signing
 * key, that it names that key, and that it is not older than this device's
 * checkpoint (8.5). `acceptAudienceKey` runs this itself.
 */
export function verifyAudienceStatement(
  sodium: Sodium,
  statement: AudienceStatement,
  signature: Uint8Array,
  ownerSigningPublicKey: Uint8Array,
  minVersion: bigint,
): AudienceStatement {
  requireOwnerKey(sodium, statement, ownerSigningPublicKey)
  if (
    signature.length !== 64 ||
    !sodium.crypto_sign_verify_detached(
      signature,
      encodeAudienceStatement(statement),
      ownerSigningPublicKey,
    )
  )
    throw new CryptoFormatError('audience statement signature invalid')
  if (statement.version < minVersion)
    throw new CryptoFormatError('audience statement rolled back')
  requireReadableWriteEpoch(statement)
  return statement
}
