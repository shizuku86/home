import { eatenSomething, fieldsOf } from './food-fields'
import type { Fields } from './food-fields'
import { FoodTampered } from './food-tampered'
import type { StoredFood } from './food-types'
import { parseStoredPhotos } from '../photos/parse-stored-photos'

/** One stored record, refused when it is not one this page wrote. */
export function parseStoredFood(json: string, cooking: boolean): StoredFood {
  const value = JSON.parse(json) as Partial<StoredFood>
  const fields = fieldsOf(cooking, value, false)
  const photos = parseStoredPhotos(value.photos)
  if (
    value.schema !== 1 ||
    !fields ||
    !eatenSomething(fields) ||
    !photos ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new FoodTampered('a stored food record is not readable')
  return {
    schema: 1,
    ...(fields as Fields),
    photos,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
