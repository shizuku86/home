import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'

// The recovery key as people write it down and type it back (4.8, A.3).

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/**
 * `bytes` as Crockford Base32, after `pad` zero bits that make whole
 * characters, in groups of 4 joined by '-' (the last may be shorter).
 */
function crockfordGroups(bytes: Uint8Array, pad: bigint): string {
  let bits = 0n
  for (const byte of bytes) bits = (bits << 8n) | BigInt(byte)
  bits <<= pad
  const length = (bytes.length * 8 + Number(pad)) / 5
  let text = ''
  for (let i = length - 1; i >= 0; i--)
    text += CROCKFORD[Number((bits >> BigInt(i * 5)) & 31n)]
  return text.match(/.{1,4}/g)!.join('-')
}

/** A recovery key: 32 random bytes shown as 52 Crockford Base32 characters in groups of 4 (4.8). */
export function formatRecoveryKey(key: Uint8Array): string {
  if (key.length !== 32) throw new CryptoFormatError('recovery key length')
  return crockfordGroups(key, 4n) // 256 bits padded to 260 = 52 × 5
}

/**
 * A short recovery key (A.3): 128 random bits as 26 Crockford characters
 * (padded to 130 bits), in groups of 4. Expanded to the recovery root by
 * `expandRecoverySeed`.
 */
export function formatShortRecoveryKey(seed: Uint8Array): string {
  if (seed.length !== 16) throw new CryptoFormatError('recovery key length')
  return crockfordGroups(seed, 2n) // 128 bits padded to 130 = 26 × 5
}

/**
 * Reads a recovery key as typed: the long form (52 characters, the 32-byte
 * root itself) or the short form (26 characters, a 16-byte seed).
 */
export function parseRecoveryKey(text: string): Uint8Array {
  const cleaned = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0')
  const shape =
    cleaned.length === 52
      ? { bytes: 32, pad: 4n }
      : cleaned.length === 26
        ? { bytes: 16, pad: 2n }
        : undefined
  if (!shape) throw new CryptoFormatError('recovery key length')
  let bits = 0n
  for (const char of cleaned) {
    const value = CROCKFORD.indexOf(char)
    if (value < 0) throw new CryptoFormatError('recovery key character')
    bits = (bits << 5n) | BigInt(value)
  }
  if ((bits & ((1n << shape.pad) - 1n)) !== 0n)
    throw new CryptoFormatError('recovery key padding')
  bits >>= shape.pad
  const key = new Uint8Array(shape.bytes)
  for (let i = shape.bytes - 1; i >= 0; i--) {
    key[i] = Number(bits & 255n)
    bits >>= 8n
  }
  return key
}

/** The 32-byte recovery root of a short key's 16-byte seed (A.3). */
export function expandRecoverySeed(sodium: Sodium, seed: Uint8Array) {
  if (seed.length !== 16) throw new CryptoFormatError('recovery key length')
  const domain = new TextEncoder().encode('shizuku86-home recovery v2\n')
  const input = new Uint8Array(domain.length + seed.length)
  input.set(domain)
  input.set(seed, domain.length)
  return sodium.crypto_generichash(32, input, null)
}
