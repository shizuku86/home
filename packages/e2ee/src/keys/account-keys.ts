import type { Sodium } from '../sodium'

/** The account keys rebuilt from the secrets in a key bundle. */
export function accountKeys(
  sodium: Sodium,
  signingSeed: Uint8Array,
  receivingSecretKey: Uint8Array,
) {
  const signing = sodium.crypto_sign_seed_keypair(signingSeed)
  return {
    signingPublicKey: signing.publicKey,
    signingSecretKey: signing.privateKey,
    receivingPublicKey: sodium.crypto_scalarmult_base(receivingSecretKey),
    receivingSecretKey,
  }
}
