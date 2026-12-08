import { encode } from '../canonical'
import type { Record } from '../canonical'
import { inviteSchema } from '../schemas'
import { equalBytes } from '../sodium'
import type { Sodium } from '../sodium'
import { deriveSubkey } from './subkeys'

/** The invite `proof` (4.1 step 6): HMAC keyed by a subkey of the invite secret `s`. */
export function inviteProof(
  sodium: Sodium,
  inviteSecret: Uint8Array,
  fields: Record,
): Uint8Array {
  return sodium.crypto_auth(
    encode(inviteSchema, fields),
    deriveSubkey(sodium, inviteSecret, 'invite'),
  )
}

export function verifyInviteProof(
  sodium: Sodium,
  inviteSecret: Uint8Array,
  fields: Record,
  proof: Uint8Array,
): boolean {
  if (proof.length !== sodium.crypto_auth_BYTES) return false
  return equalBytes(inviteProof(sodium, inviteSecret, fields), proof)
}
