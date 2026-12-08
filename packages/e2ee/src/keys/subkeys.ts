import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'

/** The `crypto_kdf` registry of A.3. Each context is used with subkey ID 1 only. */
export const KDF_CONTEXTS = {
  bundlePassword: 's86bndlp',
  bundleRecovery: 's86bndlr',
  vault: 's86vault',
  deviceCache: 's86cache',
  audienceWrap: 's86audwr',
  audienceIndex: 's86audix',
  invite: 's86invit',
  export: 's86exprt',
  loginAuth: 's86logau',
  loginUnlock: 's86logun',
  passkey: 's86pkprf',
} as const

export type KdfPurpose = keyof typeof KDF_CONTEXTS

export function deriveSubkey(
  sodium: Sodium,
  key: Uint8Array,
  purpose: KdfPurpose,
): Uint8Array {
  if (key.length !== 32) throw new CryptoFormatError('key must be 32 bytes')
  return sodium.crypto_kdf_derive_from_key(32, 1, KDF_CONTEXTS[purpose], key)
}
