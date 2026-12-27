import { isoOf } from '../sealed-records/record-times'
import type { FoodView, StoredFood } from './food-types'
import { photoViews } from '../photos/photo-types'

/** A record as the API showed it. */
export function foodViewOf(
  id: string,
  record: StoredFood,
  cooking: boolean,
): FoodView {
  return {
    id,
    photos: photoViews(id, record.photos),
    content: record.content,
    amount: record.amount,
    recordedOn: record.recordedOn,
    createdAt: isoOf(record.createdAt),
    updatedAt: isoOf(record.updatedAt),
    ...(record.items?.length ? { items: record.items } : {}),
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
