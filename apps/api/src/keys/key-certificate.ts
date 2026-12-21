import type { UserKeyRow } from './key-rows'

/**
 * A user's public keys as the API gives them: self-signed, so the browser
 * checks them before trusting them.
 */
export const keyCertificateOf = (key: UserKeyRow) => ({
  keyVersion: String(key.key_version),
  signingPublicKey: key.signing_public,
  receivingPublicKey: key.receiving_public,
  createdAt: String(key.certificate_created_at),
  signature: key.signature,
})
