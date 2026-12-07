import { isoOf } from '../sealed-records/record-times'
import type { FoodView, StoredFood } from './food-types'

/** A record as the API showed it. */
export function foodViewOf(
  id: string,
  record: StoredFood,
  cooking: boolean,
): FoodView {
  return {
    id,
    photos: record.photos.map((photo) => ({
      id: photo.id,
      url: `sealed-photo:${id}/${photo.id}`,
    })),
    content: record.content,
    amount: record.amount,
    recordedOn: record.recordedOn,
    createdAt: isoOf(record.createdAt),
    updatedAt: isoOf(record.updatedAt),
    ...(cooking
      ? {
          recipe: record.recipe,
          timesEaten: record.timesEaten,
          costPerMeal:
            record.timesEaten === 0
              ? null
              : record.amount / (record.timesEaten ?? 1),
        }
      : {}),
  }
}
