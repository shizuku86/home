import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)

// Images made small in the browser before they are sent: as WebP, or JPEG
// where the browser cannot write WebP.

/** An icon's side, in pixels. */
const iconSide = 256

/** The longest side of a photo as uploaded, in pixels. */
const photoMaxSide = 1600

/** The part of an image to draw, and the size it is drawn at. */
interface Placement {
  source: { x: number; y: number; width: number; height: number }
  width: number
  height: number
}

/**
 * Draws the part of `file` that `place` picks at the size it gives, with
 * the turn the camera recorded applied, and writes it out.
 */
async function redraw(
  file: Blob,
  place: (width: number, height: number) => Placement,
): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(say('photo.error'))
  }
  const { source, width, height } = place(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new Error(say('photo.error-2'))
  }
  context.drawImage(
    bitmap,
    source.x,
    source.y,
    source.width,
    source.height,
    0,
    0,
    width,
    height,
  )
  bitmap.close()
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
  const webp = await encode('image/webp')
  if (webp?.type === 'image/webp') return webp
  const jpeg = await encode('image/jpeg')
  if (!jpeg) throw new Error(say('photo.error-2'))
  return jpeg
}

/** A square icon from any photo: its middle, cut square, 256 pixels a side. */
export function squareIcon(file: Blob): Promise<Blob> {
  return redraw(file, (width, height) => {
    const side = Math.min(width, height)
    return {
      source: {
        x: (width - side) / 2,
        y: (height - side) / 2,
        width: side,
        height: side,
      },
      width: iconSide,
      height: iconSide,
    }
  })
}

/**
 * A photo made small enough to send: at most 1600 pixels on its longest
 * side. Phone photos of several megabytes become a few hundred kilobytes.
 */
export function shrinkPhoto(file: Blob): Promise<Blob> {
  return redraw(file, (width, height) => {
    const scale = Math.min(1, photoMaxSide / Math.max(width, height))
    return {
      source: { x: 0, y: 0, width, height },
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    }
  })
}
