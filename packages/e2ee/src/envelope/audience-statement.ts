import { encode } from '../canonical'
import { fingerprint } from '../keys'
import { KeyKind, audienceSchema } from '../schemas'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { Sodium } from '../sodium'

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
  if (
    !equalBytes(
      statement.ownerSigningFingerprint,
      fingerprint(sodium, KeyKind.signing, ownerSigningPublicKey),
    )
  )
    throw new CryptoFormatError('statement names another owner key')
  if (
    signature.length !== 64 ||
    !sodium.crypto_sign_verify_detached(
      signature,
      encode(audienceSchema, { ...statement }),
      ownerSigningPublicKey,
    )
  )
    throw new CryptoFormatError('audience statement signature invalid')
  if (statement.version < minVersion)
    throw new CryptoFormatError('audience statement rolled back')
  if (!statement.readableEpochs.includes(statement.writeEpoch))
    throw new CryptoFormatError('write epoch is not readable')
  return statement
}
