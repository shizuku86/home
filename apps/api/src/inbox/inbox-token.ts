import { toBase64Url } from './base64url'

/** A new write-only key: `hk_` and 32 random bytes, unpadded base64url. */
export function newInboxToken() {
  return `hk_${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`
}

/** What is kept of a key: its SHA-256, as hex. */
export async function inboxTokenHash(token: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  )
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

/** The key of `Authorization: Bearer hk_…`, if it is shaped as one. */
export function bearerToken(header: string | undefined) {
  const match = /^Bearer (hk_[A-Za-z0-9_-]{43})$/.exec(header ?? '')
  return match?.[1]
}
