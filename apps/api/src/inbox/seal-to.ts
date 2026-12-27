import { hsalsa, xsalsa20poly1305 } from '@noble/ciphers/salsa.js'
import { blake2b } from '@noble/hashes/blake2.js'

// libsodium's sealed box (crypto_box_seal), made on the Worker: what only
// the holder of a receiving key opens (crypto_box_seal_open), and not the
// one who sealed it. The same bytes as libsodium's:
//
//   ephemeral public key (32) || crypto_box(message, nonce, recipient, ephemeral secret)
//   nonce = BLAKE2b-192(ephemeral public key || recipient public key)
//
// crypto_box is XSalsa20-Poly1305 under HSalsa20(X25519(secret, public), 0).
// X25519 is the Worker's own (Web Crypto); the rest is @noble.

const sigma = new Uint32Array([0x61707865, 0x3320646e, 0x79622d32, 0x6b206574])

/** Little-endian words of `bytes`, and back. */
function words(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Uint32Array.from({ length: bytes.length / 4 }, (_, i) =>
    view.getUint32(i * 4, true),
  )
}
function bytesOf(values: Uint32Array) {
  const out = new Uint8Array(values.length * 4)
  const view = new DataView(out.buffer)
  values.forEach((word, i) => view.setUint32(i * 4, word, true))
  return out
}

/** crypto_box_beforenm: the key two X25519 keys share. */
function boxKey(shared: Uint8Array) {
  const out = new Uint32Array(8)
  hsalsa(sigma, words(shared), new Uint32Array(4), out)
  return bytesOf(out)
}

/** Seals `message` to the X25519 public key `recipient` (32 bytes). */
export async function sealTo(message: Uint8Array, recipient: Uint8Array) {
  if (recipient.length !== 32) throw new Error('invalid public key')
  const ephemeral = (await crypto.subtle.generateKey({ name: 'X25519' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair
  const ephemeralPublic = new Uint8Array(
    (await crypto.subtle.exportKey('raw', ephemeral.publicKey)) as ArrayBuffer,
  )
  const recipientKey = await crypto.subtle.importKey(
    'raw',
    recipient,
    { name: 'X25519' },
    false,
    [],
  )
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      // Web Crypto's name for the other key is `public` (the Workers'
      // types call it `$public`).
      { name: 'X25519', public: recipientKey } as unknown as Parameters<
        SubtleCrypto['deriveBits']
      >[0],
      ephemeral.privateKey,
      256,
    ),
  )
  const nonce = blake2b
    .create({ dkLen: 24 })
    .update(ephemeralPublic)
    .update(recipient)
    .digest()
  const box = xsalsa20poly1305(boxKey(shared), nonce).encrypt(message)
  const out = new Uint8Array(32 + box.length)
  out.set(ephemeralPublic)
  out.set(box, 32)
  return out
}
