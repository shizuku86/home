import { addDays } from '../calendar/calendar-days'
import { mealNutrients } from './food-items'
import type { FoodView } from './food-types'
import { nutrientKeys } from './nutrients'
import type { Nutrient, Nutrients } from './nutrients'

// The nutrients of each day, added up from its meals (docs/meals-api.md).
// What a food does not say is not known, not 0: a day's total is then of
// the foods that say it, and the day says how many those are.

export interface DayNutrients {
  day: string
  /** Foods eaten; a meal written in words alone counts as one. */
  foods: number
  /** Added up over the foods that say it. */
  total: Nutrients
  /** How many foods say it. */
  known: Partial<Record<Nutrient, number>>
}

/**
 * A gum whose nutrients nobody wrote: next to nothing, so it is left out
 * rather than making each day it is chewed on one not fully known.
 */
const isPlainGum = (meal: Pick<FoodView, 'items' | 'gum'>) =>
  !!meal.gum && !meal.items?.some((item) => item.nutrients)

/** Each of the `count` days up to `to`, the oldest first. */
export function dailyNutrients(
  meals: Pick<FoodView, 'recordedOn' | 'items' | 'gum'>[],
  to: string,
  count: number,
): DayNutrients[] {
  return Array.from({ length: count }, (_, index) => {
    const day = addDays(to, index - count + 1)
    const eaten = meals.filter(
      (meal) => meal.recordedOn === day && !isPlainGum(meal),
    )
    const items = eaten.flatMap((meal) => meal.items ?? [])
    const known: DayNutrients['known'] = {}
    for (const item of items)
      for (const key of nutrientKeys)
        if (item.nutrients?.[key] !== undefined)
          known[key] = (known[key] ?? 0) + 1
    return {
      day,
      foods: items.length + eaten.filter((meal) => !meal.items?.length).length,
      total: mealNutrients(items),
      known,
    }
  })
}

/** Whether some food of the day does not say how much of it it has. */
export const isPartial = (day: DayNutrients, key: Nutrient) =>
  (day.known[key] ?? 0) < day.foods

/** A round number at or above `value`, and the lines to draw up to it. */
export function scaleOf(value: number) {
  if (!(value > 0)) return { max: 1, ticks: [0, 1] }
  const power = 10 ** Math.floor(Math.log10(value / 4))
  const step =
    [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n * 4 >= value) ??
    10 * power
  const count = Math.ceil(value / step - 1e-9)
  return {
    max: step * count,
    // Not 0.30000000000000004.
    ticks: Array.from({ length: count + 1 }, (_, i) =>
      Number((i * step).toPrecision(6)),
    ),
  }
}
