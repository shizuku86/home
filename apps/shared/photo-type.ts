// The image types a photo or icon may be, told from the bytes themselves.

const photoTypes = ['image/jpeg', 'image/png', 'image/webp'] as const
export type PhotoType = (typeof photoTypes)[number]

/** Whether `value` names one of the image types a photo may be. */
export function isPhotoType(value: unknown): value is PhotoType {
  return photoTypes.includes(value as PhotoType)
}

/**
 * What the bytes really are, from their first bytes: a declared type alone
 * could let an SVG or HTML page through, to be opened as one.
 */
export function sniffPhotoType(bytes: Uint8Array): PhotoType | null {
  const starts = (...values: number[]) =>
    values.every((value, index) => bytes[index] === value)
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.slice(from, to))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}
