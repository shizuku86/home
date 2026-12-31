import type { FoodKind } from '#/lib/food/food-kinds'
import type { MealItem } from '#/lib/food/food-items'
import type { MealKind } from '#/lib/food/meal-kinds'
import type { PhotoView } from '#/lib/photos/photo-types'

import { textOf } from '#/lib/text/text'
import mealsText from '#/text/meals.gen'

const say = textOf(mealsText)
export type { FoodKind }

/** What the form sends for a meal or cooking record. */
export type FoodRecordInput = {
  content: string
  amount: number
  recordedOn: string
  recipe?: string
  timesEaten?: number
  /** A meal's いつもの foods (an empty list takes them all out). */
  items?: MealItem[]
  mealKind?: MealKind
}

/** A record as the list and the form show it. */
export type FoodRecord = FoodRecordInput & {
  id: string
  costPerMeal?: number | null
  photos?: PhotoView[]
}

export const yen = (value: number) =>
  say('food-record.text', {
    toLocaleString: value.toLocaleString('ja-JP', { maximumFractionDigits: 2 }),
  })
