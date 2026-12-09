import { fieldsOf } from './food-fields'
import type { Fields } from './food-fields'
import { FoodTampered } from './food-tampered'
import type { StoredFood, StoredPhoto } from './food-types'
import { isPhotoType } from '../../../../shared/photo-type'
import { photosPerRecord } from './photo-rules'

/** One stored record, refused when it is not one this page wrote. */
export function parseStoredFood(json: string, cooking: boolean): StoredFood {
  const value = JSON.parse(json) as Partial<StoredFood>
  const fields = fieldsOf(cooking, value, false)
  const photos = Array.isArray(value.photos) ? value.photos : undefined
  if (
    value.schema !== 1 ||
    !fields ||
    !photos ||
    photos.length > photosPerRecord ||
    !photos.every(
      (p: Partial<StoredPhoto>) =>
        typeof p.id === 'string' &&
        typeof p.key === 'string' &&
        isPhotoType(p.type) &&
        // Photos moved from plaintext name the one they came from.
        ['undefined', 'string'].includes(typeof (p as { from?: unknown }).from),
    ) ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new FoodTampered('a stored food record is not readable')
  return {
    schema: 1,
    ...(fields as Fields),
    photos: photos.map((p) => ({
      id: p.id,
      key: p.key,
      type: p.type,
    })),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
