/** An icon's side, in pixels. */
export const iconSide = 256

/**
 * A square icon from any photo: its middle, cut square and made 256 pixels
 * on a side, as WebP (or JPEG where the browser cannot write WebP).
 */
export async function squareIcon(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(
      'この画像は読み込めませんでした。JPEG・PNG・WebPの画像を選んでください。',
    )
  }
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = iconSide
  canvas.height = iconSide
  const context = canvas.getContext('2d')
  if (!context) throw new Error('画像を縮小できませんでした。')
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    iconSide,
    iconSide,
  )
  bitmap.close()
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
  const webp = await encode('image/webp')
  if (webp?.type === 'image/webp') return webp
  const jpeg = await encode('image/jpeg')
  if (!jpeg) throw new Error('画像を縮小できませんでした。')
  return jpeg
}

/** The longest side of a photo as uploaded, in pixels. */
export const photoMaxSide = 1600

/** Photos one record can have (as the API allows). */
export const photosPerRecord = 6

/**
 * A photo made small enough to send: at most 1600 pixels on its longest
 * side, as WebP (or JPEG where the browser cannot write WebP). Phone photos
 * of several megabytes become a few hundred kilobytes, and the turn the
 * camera recorded is applied.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(
      'この画像は読み込めませんでした。JPEG・PNG・WebPの画像を選んでください。',
    )
  }
  const scale = Math.min(
    1,
    photoMaxSide / Math.max(bitmap.width, bitmap.height),
  )
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('画像を縮小できませんでした。')
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
  const webp = await encode('image/webp')
  if (webp?.type === 'image/webp') return webp
  const jpeg = await encode('image/jpeg')
  if (!jpeg) throw new Error('画像を縮小できませんでした。')
  return jpeg
}
