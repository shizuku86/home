/** Photos one record can have (as the API). */
export const photosPerRecord = 6
/** The largest photo taken (as the API). */
export const maxPhotoBytes = 5 * 1024 * 1024

/** What the bytes really are, from their first bytes (as the API). */
export function sniffPhotoType(bytes: Uint8Array) {
  const starts = (...values: number[]) =>
    values.every((value, index) => bytes[index] === value)
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.slice(from, to))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** The image types a photo may be. */
export const photoTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
