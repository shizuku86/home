import { encode } from '../canonical'
import type { KeyKind } from '../schemas'
import { fingerprintSchema } from '../schemas'
import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'

// Fingerprints of public keys and the number two people compare
// (docs/e2ee-design.md 2.4).

export function fingerprint(
  sodium: Sodium,
  kind: (typeof KeyKind)[keyof typeof KeyKind],
  publicKey: Uint8Array,
): Uint8Array {
  return sodium.crypto_generichash(
    32,
    encode(fingerprintSchema, { kind, publicKey }),
    null,
  )
}

function safetyDigits(fp: Uint8Array): string {
  let digits = ''
  for (let i = 0; i < 30; i += 5) {
    let chunk = 0n
    for (let j = 0; j < 5; j++) chunk = (chunk << 8n) | BigInt(fp[i + j]!)
    digits += (chunk % 100000n).toString().padStart(5, '0')
  }
  return digits
}

/**
 * The 60-digit number two people read out to each other (2.4). Both sides
 * get the same number: the half for the smaller fingerprint comes first.
 */
export function safetyNumber(a: Uint8Array, b: Uint8Array): string {
  if (a.length !== 32 || b.length !== 32)
    throw new CryptoFormatError('fingerprints must be 32 bytes')
  let first = a
  let second = b
  for (let i = 0; i < 32; i++) {
    if (a[i] === b[i]) continue
    if (a[i]! > b[i]!) [first, second] = [b, a]
    break
  }
  const digits = safetyDigits(first) + safetyDigits(second)
  return digits.match(/.{5}/g)!.join(' ')
}
