const uuidV4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

// Lossless URL representation: keep all 122 random bits of the UUID v4.
// Database IDs, foreign keys and API parameters remain unchanged.
export function encodeBookId(id: string): string {
  if (!uuidV4.test(id)) return id
  const hex = id.replaceAll('-', '')
  const bytes = hex.match(/../g)!.map((byte) => parseInt(byte, 16))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

export function decodeBookId(value: string): string {
  // Restrict the final character to canonical, zero-padded Base64url bits.
  if (!/^[A-Za-z0-9_-]{21}[AQgw]$/.test(value)) return value
  const hex = Array.from(
    atob(value.replaceAll('-', '+').replaceAll('_', '/') + '=='),
    (byte) => byte.charCodeAt(0).toString(16).padStart(2, '0'),
  ).join('')
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  return uuidV4.test(id) ? id : value
}
