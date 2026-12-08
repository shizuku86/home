import { encode } from '../canonical'
import type { Record, Schema } from '../canonical'
import type { Sodium } from '../sodium'

/** Ed25519 signature over the canonical encoding. */
export function signCanonical(
  sodium: Sodium,
  schema: Schema,
  record: Record,
  signingSecretKey: Uint8Array,
): Uint8Array {
  return sodium.crypto_sign_detached(encode(schema, record), signingSecretKey)
}

export function verifyCanonical(
  sodium: Sodium,
  schema: Schema,
  record: Record,
  signature: Uint8Array,
  signingPublicKey: Uint8Array,
): boolean {
  if (signature.length !== 64 || signingPublicKey.length !== 32) return false
  return sodium.crypto_sign_verify_detached(
    signature,
    encode(schema, record),
    signingPublicKey,
  )
}
