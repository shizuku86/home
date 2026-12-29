import { useState } from 'react'

import { foodItemLimits } from '#/lib/food/food-items'
import type { FoodItem } from '#/lib/food/food-items'
import { NewButton } from '../../new-button'
import { NewDialog } from '../../new-dialog'
import { newFieldLook } from '../../new-field-look'
import { MealFoodDialog } from './meal-food-dialog'
import { MealFoodsField } from './meal-foods-field'
import { labelLook } from './number-field'
import { useFoodRows } from './use-meal-foods'
import type { MealDish } from './use-meal-foods'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/**
 * 料理: its name and the foods in it, each as much as was eaten. Kept in
 * the meal being recorded, which is saved on its own.
 */
export function DishDialog({
  foods,
  dish,
  max,
  taken,
  onSave,
  onClose,
}: {
  foods: FoodItem[] | undefined
  dish: MealDish
  /** The most foods it may have. */
  max: number
  /** The names of the meal's other dishes: two of one name would be one. */
  taken: string[]
  onSave: (dish: MealDish) => void
  onClose: () => void
}) {
  const [typed, setTyped] = useState(dish.name)
  const name = typed.trim()
  const parts = useFoodRows(dish.items, max)
  const isTaken = taken.includes(name)
  const items = parts.items
  return (
    <NewDialog
      title={
        dish.items.length
          ? say('meals.dish-edit', { name: dish.name })
          : say('meals.dish-add')
      }
      onClose={onClose}
      footer={
        <NewButton
          disabled={!name || isTaken || !items?.length}
          className="h-9 px-4 text-n-sm"
          onClick={() => items && onSave({ key: dish.key, name, items })}
        >
          {say('meals.dish-save')}
        </NewButton>
      }
    >
      <div className="grid gap-4">
        <label className={labelLook}>
          {say('meals.dish-name')}
          <input
            className={newFieldLook}
            maxLength={foodItemLimits.name}
            placeholder={say('meals.dish-placeholder')}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        {isTaken && (
          <p role="alert" className="text-n-sm text-n-danger">
            {say('meals.dish-taken')}
          </p>
        )}
        <p className="text-n-xs text-n-muted">{say('meals.dish-note')}</p>
        <MealFoodsField foods={foods} meal={parts} />
      </div>
      <MealFoodDialog meal={parts} addTitle={say('meals.part-add')} />
    </NewDialog>
  )
}
