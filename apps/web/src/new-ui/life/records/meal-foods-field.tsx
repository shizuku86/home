import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'

import { isDrink, mealText, quantityText } from '#/lib/food/food-items'
import type { FoodItem } from '#/lib/food/food-items'
import { cn } from '#/lib/utils'
import { CheckChip } from '../../check-chip'
import { NewButton } from '../../new-button'
import { newFieldLook } from '../../new-field-look'
import type { FoodRows, MealFoods } from './use-meal-foods'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const yen = (value: number) => value.toLocaleString('ja-JP')

/**
 * いつもの: each reusable food a checkbox (納豆 50g); those checked are
 * listed under them with how much was eaten, its price in step, beside
 * those added for this meal alone and those chosen before and since
 * deleted. Each has × to take it out of the meal, and its own window, with its
 * nutrients (`MealFoodDialogs`, which the form's owner shows).
 * With `dishes`, those of the meal are listed after them, each with its
 * own window; without, these are the foods of one dish (`DishDialog`).
 */
export function MealFoodsField({
  foods,
  meal,
  dishes,
  disabled,
}: {
  /** The foods kept; undefined while they are read. */
  foods: FoodItem[] | undefined
  meal: FoodRows
  dishes?: Pick<MealFoods, 'dishes' | 'editDish' | 'dropDish'>
  disabled?: boolean
}) {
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
      <div className="flex flex-wrap gap-2">
        <NewButton
          look="secondary"
          aria-haspopup="dialog"
          disabled={meal.isFull}
          className="h-8 w-fit px-3 text-n-xs"
          onClick={() => meal.edit()}
        >
          {dishes ? say('meals.food-add') : say('meals.part-add')}
        </NewButton>
        {dishes && (
          <NewButton
            look="secondary"
            aria-haspopup="dialog"
            disabled={meal.isFull}
            className="h-8 w-fit px-3 text-n-xs"
            onClick={() => dishes.editDish()}
          >
            {say('meals.dish-add')}
          </NewButton>
        )}
      </div>
      {meal.rows.length > 0 && (
        <ul
          aria-label={dishes ? say('meals.foods-eaten') : say('meals.parts')}
          className="grid gap-2"
        >
          {meal.rows.map((row, index) => {
            const item = meal.items?.[index]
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
              </li>
            )
          })}
        </ul>
      )}
      {!!dishes?.dishes.length && (
        <ul aria-label={say('meals.dishes')} className="grid gap-2">
          {dishes.dishes.map((dish) => (
            <li
              key={dish.key}
              className="flex items-center gap-2 rounded-md border border-n-line px-3 py-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-n-sm font-bold [overflow-wrap:anywhere]">
                  {dish.name}
                </span>
                <span className="block text-n-xs text-n-muted [overflow-wrap:anywhere]">
                  {mealText({ content: '', items: dish.items })}
                </span>
              </span>
              <NewButton
                look="secondary"
                aria-haspopup="dialog"
                aria-label={say('meals.dish-edit-of', { name: dish.name })}
                className="h-7 shrink-0 px-3 text-n-xs"
                onClick={() => dishes.editDish(dish)}
              >
                {say('meals.dish-parts')}
              </NewButton>
              <button
                type="button"
                aria-label={say('meals.foods-drop', { name: dish.name })}
                className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
                onClick={() => dishes.dropDish(dish.key)}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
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
