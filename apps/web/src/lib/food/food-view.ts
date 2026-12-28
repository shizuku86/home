import { isoOf } from '../sealed-records/record-times'
import { kindFromWords } from './meal-kinds'
import type { FoodView, StoredFood } from './food-types'
import { photoViews } from '../photos/photo-types'

/** A record as the API showed it. */
export function foodViewOf(
  id: string,
  record: StoredFood,
  cooking: boolean,
): FoodView {
  const written = cooking ? undefined : kindFromWords(record.content)
  const mealKind = record.mealKind ?? written?.mealKind
  // The words stay when they are all there is of the meal.
  const content =
    !record.mealKind && (written?.content.trim() || record.items?.length)
      ? (written?.content ?? record.content)
      : record.content
  return {
    id,
    photos: photoViews(id, record.photos),
    content,
    ...(mealKind && !cooking ? { mealKind } : {}),
    amount: record.amount,
    recordedOn: record.recordedOn,
    createdAt: isoOf(record.createdAt),
    updatedAt: isoOf(record.updatedAt),
    ...(record.gum ? { gum: record.gum } : {}),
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
