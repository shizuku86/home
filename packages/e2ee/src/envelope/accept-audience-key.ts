import { decode, encode } from '../canonical'
import { fingerprint } from '../keys'
import { KeyKind, audienceKeyPlainSchema, audienceKeySchema } from '../schemas'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { Sodium } from '../sodium'
import { grantRecord } from './audience-key-grant'
import type { AudienceKeyGrant } from './audience-key-grant'
import { verifyAudienceStatement } from '../audience-statement'
import type { SignedAudienceStatement } from '../audience-statement'

/**
 * The member accepts an audience key only if the current statement, verified
 * here with the owner's pinned key (`grant.ownerSigningPublicKey`), lists
 * them with this receiving key and the epoch is readable; then it checks the
 * owner's signature on the hand-over, opens the sealed box and checks that it
 * names the same audience and epoch.
 */
export function acceptAudienceKey(
  sodium: Sodium,
  grant: AudienceKeyGrant,
  handOver: { wrapped: Uint8Array; signature: Uint8Array },
  recipientReceivingSecretKey: Uint8Array,
  current: SignedAudienceStatement,
): Uint8Array {
  const statement = verifyAudienceStatement(
    sodium,
    current.statement,
    current.signature,
    grant.ownerSigningPublicKey,
    current.minVersion,
  )
  if (
    !equalBytes(statement.audienceId, grant.audienceId) ||
    !equalBytes(statement.ownerId, grant.ownerId) ||
    !equalBytes(
      statement.ownerSigningFingerprint,
      fingerprint(sodium, KeyKind.signing, grant.ownerSigningPublicKey),
    )
  )
    throw new CryptoFormatError('hand-over does not match the audience')
  if (!statement.readableEpochs.includes(grant.epoch))
    throw new CryptoFormatError('epoch is not readable in the audience')
  const receivingFingerprint = fingerprint(
    sodium,
    KeyKind.receiving,
    grant.recipientReceivingPublicKey,
  )
  if (
    !statement.members.some(
      (member) =>
        equalBytes(member.userId, grant.recipientId) &&
        equalBytes(member.receivingFingerprint, receivingFingerprint),
    )
  )
    throw new CryptoFormatError('recipient is not a member of the audience')
  const signed = encode(
    audienceKeySchema,
    grantRecord(sodium, grant, handOver.wrapped),
  )
  if (
    handOver.signature.length !== 64 ||
    !sodium.crypto_sign_verify_detached(
      handOver.signature,
      signed,
      grant.ownerSigningPublicKey,
    )
  )
    throw new CryptoFormatError('audience key signature invalid')
  let plain: Uint8Array
  try {
    plain = sodium.crypto_box_seal_open(
      handOver.wrapped,
      grant.recipientReceivingPublicKey,
      recipientReceivingSecretKey,
    )
  } catch {
    throw new CryptoFormatError('audience key cannot be opened')
  }
  const inner = decode(audienceKeyPlainSchema, plain) as {
    audienceId: Uint8Array
    epoch: bigint
    audienceKey: Uint8Array
  }
  if (
    !equalBytes(inner.audienceId, grant.audienceId) ||
    inner.epoch !== grant.epoch
  )
    throw new CryptoFormatError('audience key names another audience or epoch')
  return inner.audienceKey
}
