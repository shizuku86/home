import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'

// Byte strings on the wire: unpadded base64url.

export function toBase64(sodium: Sodium, bytes: Uint8Array): string {
  return sodium.to_base64(bytes, sodium.base64_variants.URLSAFE_NO_PADDING)
}

/** Decodes; CryptoFormatError when it is not base64url or not `length` bytes. */
export function fromBase64(
  sodium: Sodium,
  text: string,
  length?: number,
): Uint8Array {
  let bytes: Uint8Array
  try {
    bytes = sodium.from_base64(text, sodium.base64_variants.URLSAFE_NO_PADDING)
  } catch {
    throw new CryptoFormatError('invalid base64url')
  }
  if (length !== undefined && bytes.length !== length)
    throw new CryptoFormatError(`expected ${length} bytes`)
  return bytes
}
