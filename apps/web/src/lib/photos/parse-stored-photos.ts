import { isPhotoType } from '../../../../shared/photo-type'
import { photosPerRecord } from './photo-rules'
import type { StoredPhoto } from './photo-types'

/** A record's stored photos, or undefined when they are not readable. */
export function parseStoredPhotos(value: unknown): StoredPhoto[] | undefined {
  if (!Array.isArray(value) || value.length > photosPerRecord) return undefined
  if (
    !value.every(
      (p: Partial<StoredPhoto>) =>
        typeof p.id === 'string' &&
        typeof p.key === 'string' &&
        isPhotoType(p.type) &&
        // Photos moved from plaintext name the one they came from.
        ['undefined', 'string'].includes(typeof (p as { from?: unknown }).from),
    )
  )
    return undefined
  return (value as StoredPhoto[]).map((p) => ({
    id: p.id,
    key: p.key,
    type: p.type,
  }))
}
