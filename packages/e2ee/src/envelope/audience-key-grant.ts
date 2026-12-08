import { fingerprint } from '../keys'
import { KeyKind } from '../schemas'
import type { Sodium } from '../sodium'

// The audience key hand-over (A.2 `audience-key`): who gives which key to
// whom, and the record the owner signs for it.

export interface AudienceKeyGrant {
  audienceId: Uint8Array
  ownerId: Uint8Array
  ownerSigningPublicKey: Uint8Array
  epoch: bigint
  recipientId: Uint8Array
  recipientReceivingPublicKey: Uint8Array
}

/** What the owner signs for a hand-over of the sealed key `wrapped`. */
export function grantRecord(
  sodium: Sodium,
  grant: AudienceKeyGrant,
  wrapped: Uint8Array,
) {
  return {
    audienceId: grant.audienceId,
    ownerId: grant.ownerId,
    ownerSigningFingerprint: fingerprint(
      sodium,
      KeyKind.signing,
      grant.ownerSigningPublicKey,
    ),
    epoch: grant.epoch,
    recipientId: grant.recipientId,
    recipientReceivingFingerprint: fingerprint(
      sodium,
      KeyKind.receiving,
      grant.recipientReceivingPublicKey,
    ),
    wrappedKeyHash: sodium.crypto_generichash(32, wrapped, null),
  }
}
