import sodiumModule from 'libsodium-wrappers-sumo'

export type Sodium = typeof sodiumModule

/**
 * The loaded libsodium. The sumo build is needed for Argon2id
 * (`crypto_pwhash`). Callers load it only on pages that use encryption, so
 * the WebAssembly is not part of every page (docs/e2ee-design.md 2.1).
 */
export async function loadSodium(): Promise<Sodium> {
  await sodiumModule.ready
  return sodiumModule
}

export class CryptoFormatError extends Error {
  override name = 'CryptoFormatError'
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!
  return diff === 0
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}
