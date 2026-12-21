import type { Sodium } from '@shizuku86/e2ee'

import type { PhotoCipher } from './photo-types'

/** Binds a blob to its id and type: the server cannot swap or relabel it. */
export const photoAd = (id: string, type: string) =>
  `shizuku86/photo/v1\n${id}\n${type}`

export function photoCipher(sodium: Sodium): PhotoCipher {
  const npub = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES
  return {
    seal(bytes, ad) {
      const key = sodium.crypto_aead_xchacha20poly1305_ietf_keygen()
      const nonce = sodium.randombytes_buf(npub)
      const sealed = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        bytes,
        ad,
        null,
        nonce,
        key,
      )
      const data = new Uint8Array(npub + sealed.length)
      data.set(nonce)
      data.set(sealed, npub)
      return {
        key: sodium.to_base64(key, sodium.base64_variants.ORIGINAL),
        data,
      }
    },
    open(key, data, ad) {
      return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        data.subarray(npub),
        ad,
        data.subarray(0, npub),
        sodium.from_base64(key, sodium.base64_variants.ORIGINAL),
      )
    },
  }
}
