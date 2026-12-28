import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'

import { isDrink, quantityText } from '#/lib/food/food-items'
import type { FoodItem } from '#/lib/food/food-items'
import { cn } from '#/lib/utils'
import { CheckChip } from '../../check-chip'
import { NewButton } from '../../new-button'
import { newFieldLook } from '../../new-field-look'
import type { MealFoods } from './use-meal-foods'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const yen = (value: number) => value.toLocaleString('ja-JP')

/**
 * いつもの: each reusable food a checkbox (納豆 50g); those checked are
 * listed under them with how much was eaten, its price in step. A food
 * chosen before and since deleted stays listed, with × to take it out, as
 * does one added for this meal alone. Each has its own window, with its
 * nutrients (`MealFoodDialog`, which the form's owner shows).
 */
export function MealFoodsField({
  foods,
  meal,
  disabled,
}: {
  /** The foods kept; undefined while they are read. */
  foods: FoodItem[] | undefined
  meal: MealFoods
  disabled?: boolean
}) {
  const kept = new Set(foods?.map((food) => food.id))
  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="mb-1 text-n-xs font-bold text-n-muted">
        {say('meals.foods')}
      </legend>
      {!foods ? (
        <p role="status" className="text-n-sm text-n-muted">
          {say('meals.foods-loading')}
        </p>
      ) : !foods.length ? (
        <p className="text-n-sm text-n-muted">{say('meals.foods-none')}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {foods.map((food) => {
            return (
              <li key={food.id}>
                <CheckChip
                  checked={meal.isChosen(food)}
                  onChange={(on) => meal.choose(food, on)}
                >
                  {food.name} {quantityText(food)}
                </CheckChip>
              </li>
            )
          })}
        </ul>
      )}
      <Link
        to="/life/foods"
        className="w-fit text-n-xs text-n-accent hover:underline"
      >
        {say('meals.foods-manage')}
      </Link>
      <NewButton
        look="secondary"
        aria-haspopup="dialog"
        disabled={meal.isFull}
        className="h-8 w-fit px-3 text-n-xs"
        onClick={() => meal.edit()}
      >
        {say('meals.food-add')}
      </NewButton>
      {meal.rows.length > 0 && (
        <ul aria-label={say('meals.foods-eaten')} className="grid gap-2">
          {meal.rows.map((row, index) => {
            const item = meal.items?.[index]
            const gone = !('id' in row.base) && !kept.has(row.key)
            return (
              <li
                key={row.key}
                className="flex flex-wrap items-center gap-2 rounded-md border border-n-line px-3 py-2"
              >
                <span className="min-w-24 flex-1 truncate text-n-sm font-bold">
                  {row.base.name}
                </span>
                <label className="flex items-center gap-1 text-n-sm">
                  <span className="sr-only">
                    {isDrink(row.base)
                      ? say('meals.foods-count', { name: row.base.name })
                      : say('meals.foods-quantity', { name: row.base.name })}
                  </span>
                  <input
                    inputMode="decimal"
                    aria-invalid={item ? undefined : true}
                    className={cn(
                      newFieldLook,
                      'h-9 w-20 text-right text-n-sm',
                    )}
                    value={row.quantity}
                    onChange={(event) =>
                      meal.setQuantity(row.key, event.target.value)
                    }
                  />
                  <span className="min-w-8 whitespace-nowrap text-n-muted">
                    {isDrink(row.base)
                      ? `×${quantityText({ ...row.base, quantity: 1 })}`
                      : row.base.unit}
                  </span>
                </label>
                <span className="w-16 text-right text-n-sm text-n-muted tabular-nums">
                  {item?.price == null
                    ? say('meals.foods-no-price')
                    : say('meals.yen', { yen: yen(item.price) })}
                </span>
                <NewButton
                  look="secondary"
                  aria-haspopup="dialog"
                  aria-label={say('meals.food-edit-of', {
                    name: row.base.name,
                  })}
                  className="h-7 px-3 text-n-xs"
                  onClick={() => meal.edit(row)}
                >
                  {say('meals.food-details')}
                </NewButton>
                {gone && (
                  <button
                    type="button"
                    aria-label={say('meals.foods-drop', {
                      name: row.base.name,
                    })}
                    className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
                    onClick={() => meal.drop(row.key)}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {meal.rows.length > 0 && !meal.items && (
        <p role="alert" className="text-n-sm text-n-danger">
          {say('meals.foods-bad-quantity')}
        </p>
      )}
    </fieldset>
  )
}
