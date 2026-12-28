import { FoodItemDialog } from './food-item-dialog'
import type { MealFoods } from './use-meal-foods'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/**
 * A food of the meal being recorded, added or changed for this meal alone:
 * the same window as いつもの. It stands outside the meal's own form, so
 * that Enter in it does not save the meal.
 */
export function MealFoodDialog({ meal }: { meal: MealFoods }) {
  const { editing } = meal
  if (!editing) return null
  return (
    <FoodItemDialog
      title={
        editing.food
          ? say('meals.food-edit', { name: editing.food.name })
          : say('meals.food-add')
      }
      food={editing.food}
      onSave={(fields) => {
        meal.put(editing.key, fields)
        return true
      }}
      onClose={meal.closeEditing}
    />
  )
}
