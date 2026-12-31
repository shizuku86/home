import type { FoodItem } from '#/lib/food/food-items'
import { DishDialog } from './dish-dialog'
import { FoodItemDialog } from './food-item-dialog'
import type { FoodRows, MealFoods } from './use-meal-foods'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/**
 * A food of the meal being recorded (or of a dish of it), added or changed
 * for this meal alone: the same window as いつもの. It stands outside the
 * meal's own form, so that Enter in it does not save the meal.
 */
export function MealFoodDialog({
  meal,
  addTitle,
}: {
  meal: FoodRows
  addTitle: string
}) {
  const { editing } = meal
  if (!editing) return null
  return (
    <FoodItemDialog
      title={
        editing.food
          ? say('meals.food-edit', { name: editing.food.name })
          : addTitle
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

/** The windows a meal's form opens: of one food, and of one dish. */
export function MealFoodDialogs({
  foods,
  meal,
}: {
  foods: FoodItem[] | undefined
  meal: MealFoods
}) {
  return (
    <>
      <MealFoodDialog meal={meal} addTitle={say('meals.food-add')} />
      {meal.editingDish && (
        <DishDialog
          key={meal.editingDish.key}
          foods={foods}
          dish={meal.editingDish}
          max={meal.roomFor(meal.editingDish)}
          taken={meal.dishes
            .filter(({ key }) => key !== meal.editingDish?.key)
            .map(({ name }) => name)}
          onSave={(dish) => {
            meal.putDish(dish)
            meal.closeDish()
          }}
          onClose={meal.closeDish}
        />
      )}
    </>
  )
}
