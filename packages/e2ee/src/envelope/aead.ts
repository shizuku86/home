import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'

// XChaCha20-Poly1305 with a 24-byte nonce, as every wrapping format of
// docs/e2ee-design.md A.4 uses it.

/** Encrypts with `nonce`, or a fresh one when it is omitted. */
export function aeadEncrypt(
  sodium: Sodium,
  key: Uint8Array,
  plaintext: Uint8Array,
  ad: Uint8Array,
  nonce?: Uint8Array,
) {
  const n =
    nonce ??
    sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES)
  if (n.length !== 24) throw new CryptoFormatError('nonce must be 24 bytes')
  return {
    nonce: n,
    ciphertext: sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plaintext,
      ad,
      null,
      n,
      key,
    ),
  }
}

/** Decrypts; CryptoFormatError when it does not open. */
export function aeadDecrypt(
  sodium: Sodium,
  key: Uint8Array,
  ciphertext: Uint8Array,
  ad: Uint8Array,
  nonce: Uint8Array,
): Uint8Array {
  if (nonce.length !== 24) throw new CryptoFormatError('nonce must be 24 bytes')
  try {
    return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      ciphertext,
      ad,
      nonce,
      key,
    )
  } catch {
    throw new CryptoFormatError('decryption failed')
  }
}
