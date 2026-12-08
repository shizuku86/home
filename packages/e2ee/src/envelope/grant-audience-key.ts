import { encode } from '../canonical'
import { audienceKeyPlainSchema, audienceKeySchema } from '../schemas'
import type { Sodium } from '../sodium'
import { grantRecord } from './audience-key-grant'
import type { AudienceKeyGrant } from './audience-key-grant'

/** The owner wraps an audience key for one member and signs the hand-over (4.4). */
export function grantAudienceKey(
  sodium: Sodium,
  grant: AudienceKeyGrant,
  audienceKey: Uint8Array,
  ownerSigningSecretKey: Uint8Array,
) {
  const wrapped = sodium.crypto_box_seal(
    encode(audienceKeyPlainSchema, {
      audienceId: grant.audienceId,
      epoch: grant.epoch,
      audienceKey,
    }),
    grant.recipientReceivingPublicKey,
  )
  const signature = sodium.crypto_sign_detached(
    encode(audienceKeySchema, grantRecord(sodium, grant, wrapped)),
    ownerSigningSecretKey,
  )
  return { wrapped, signature }
}
