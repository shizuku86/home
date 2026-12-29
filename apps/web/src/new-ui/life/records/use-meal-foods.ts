import { useState } from 'react'

import { byDish, eatenAs, foodItemLimits } from '#/lib/food/food-items'
import type { FoodItem, FoodItemFields, MealItem } from '#/lib/food/food-items'

/** One food chosen for a meal: what it is from, and the amount typed. */
export interface MealFoodRow {
  /** The food (or, for a meal recorded before, its copy) it scales from. */
  base: FoodItem | MealItem
  /** The food's id, or the copy's place when it names none. */
  key: string
  quantity: string
}

/** A dish of the meal, and the foods in it. */
export interface MealDish {
  key: string
  name: string
  items: MealItem[]
}

const quantityOf = (text: string) => {
  const value = Number(text.trim())
  return text.trim() !== '' &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= 100_000 &&
    Math.abs(Math.round(value * 100) - value * 100) < 1e-6
    ? value
    : undefined
}

const costOf = (items: MealItem[]) =>
  items.reduce((sum, item) => sum + (item.price ?? 0), 0)

/** Each its own key: a food eaten twice (as ChatGPT may say) is two rows. */
function rowsOf(items: MealItem[]) {
  const taken = new Set<string>()
  return items.map((item, index): MealFoodRow => {
    const id = item.itemId
    const key = id !== null && !taken.has(id) ? id : `kept-${index}`
    taken.add(key)
    return { base: item, key, quantity: String(item.quantity) }
  })
}

/**
 * The foods chosen for a meal, or for a dish of it, and how much of each,
 * at most `max`: those it has already when it is rewritten. `items` is
 * undefined while an amount typed is not a number above 0.
 */
export function useFoodRows(initial: MealItem[], max: number) {
  const [rows, setRows] = useState(() => rowsOf(initial))
  /** The food whose window is open: one of the rows, or a new one. */
  const [editing, setEditing] = useState<{
    key: string
    food?: FoodItemFields
  }>()
  const eaten = rows.map((row) => {
    const quantity = quantityOf(row.quantity)
    return quantity === undefined ? undefined : eatenAs(row.base, quantity)
  })
  const items = eaten.every((item): item is MealItem => item !== undefined)
    ? eaten
    : undefined
  return {
    rows,
    items,
    /** What the foods with a price cost, as eaten (0 when none has one). */
    total: costOf(items ?? []),
    isChosen: (food: FoodItem) => rows.some((row) => row.key === food.id),
    /** Chooses a food, as much as is usually eaten; or no longer. */
    choose: (food: FoodItem, chosen: boolean) =>
      setRows((now) =>
        chosen
          ? now.some((row) => row.key === food.id)
            ? now
            : [
                ...now,
                { base: food, key: food.id, quantity: String(food.quantity) },
              ]
          : now.filter((row) => row.key !== food.id),
      ),
    editing,
    /** Opens the window of a row, as much as is typed; or of a new food. */
    edit: (row?: MealFoodRow) =>
      setEditing(
        row
          ? {
              key: row.key,
              food: eatenAs(
                row.base,
                quantityOf(row.quantity) ?? row.base.quantity,
              ),
            }
          : { key: crypto.randomUUID() },
      ),
    closeEditing: () => setEditing(undefined),
    isFull: rows.length >= max,
    /** A food as it is for this meal alone: いつもの stays as it is. */
    put: (key: string, fields: FoodItemFields) =>
      setRows((now) => {
        const row = now.find((other) => other.key === key)
        const itemId = !row
          ? null
          : 'id' in row.base
            ? row.base.id
            : row.base.itemId
        const changed = {
          base: { itemId, ...fields },
          key,
          quantity: String(fields.quantity),
        }
        return row
          ? now.map((other) => (other === row ? changed : other))
          : [...now, changed]
      }),
    /** Takes out a food chosen before that is no longer among them. */
    drop: (key: string) =>
      setRows((now) => now.filter((row) => row.key !== key)),
    setQuantity: (key: string, quantity: string) =>
      setRows((now) =>
        now.map((row) => (row.key === key ? { ...row, quantity } : row)),
      ),
  }
}

export type FoodRows = ReturnType<typeof useFoodRows>

/**
 * All of a meal: the foods eaten as they are (`useFoodRows`), and its
 * dishes, each with the foods in it. `items` is both, as the record keeps
 * them.
 */
export function useMealFoods(initial: MealItem[] = []) {
  const [dishes, setDishes] = useState<MealDish[]>(() =>
    byDish(initial).flatMap(({ dish, items }, index) =>
      dish === undefined ? [] : [{ key: `kept-${index}`, name: dish, items }],
    ),
  )
  const [editingDish, setEditingDish] = useState<MealDish>()
  const inDishes = dishes.flatMap(({ name, items }) =>
    items.map((item) => ({ ...item, dish: name })),
  )
  const foods = useFoodRows(
    initial.filter((item) => item.dish === undefined),
    foodItemLimits.perMeal - inDishes.length,
  )
  const count = foods.rows.length + inDishes.length
  return {
    ...foods,
    items: foods.items && [...foods.items, ...inDishes],
    total: foods.total + costOf(inDishes),
    /** Whether anything is chosen. */
    hasFoods: count > 0,
    dishes,
    editingDish,
    /** Opens the window of a dish, or of a new one. */
    editDish: (dish?: MealDish) =>
      setEditingDish(dish ?? { key: crypto.randomUUID(), name: '', items: [] }),
    closeDish: () => setEditingDish(undefined),
    /** How many foods the dish may have, beside the rest of the meal. */
    roomFor: (dish: MealDish) =>
      foodItemLimits.perMeal -
      count +
      (dishes.find(({ key }) => key === dish.key)?.items.length ?? 0),
    putDish: (dish: MealDish) =>
      setDishes((now) =>
        now.some(({ key }) => key === dish.key)
          ? now.map((other) => (other.key === dish.key ? dish : other))
          : [...now, dish],
      ),
    dropDish: (key: string) =>
      setDishes((now) => now.filter((dish) => dish.key !== key)),
  }
}

export type MealFoods = ReturnType<typeof useMealFoods>
