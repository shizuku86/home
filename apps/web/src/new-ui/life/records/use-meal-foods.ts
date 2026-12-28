import { useState } from 'react'

import { eatenAs, foodItemLimits } from '#/lib/food/food-items'
import type { FoodItem, FoodItemFields, MealItem } from '#/lib/food/food-items'

/** One food chosen for a meal: what it is from, and the amount typed. */
export interface MealFoodRow {
  /** The food (or, for a meal recorded before, its copy) it scales from. */
  base: FoodItem | MealItem
  /** The food's id, or the copy's place when it names none. */
  key: string
  quantity: string
}

const keyOf = (item: FoodItem | MealItem, index: number) =>
  'id' in item ? item.id : (item.itemId ?? `kept-${index}`)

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

/**
 * The いつもの foods chosen for a meal and how much of each: the meal's
 * own when it is rewritten. `items` is undefined while an amount typed is
 * not a number above 0.
 */
export function useMealFoods(initial: MealItem[] = []) {
  const [rows, setRows] = useState<MealFoodRow[]>(() =>
    initial.map((item, index) => ({
      base: item,
      key: keyOf(item, index),
      quantity: String(item.quantity),
    })),
  )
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
  /** What the foods with a price cost, as eaten (0 when none has one). */
  const total = (items ?? []).reduce((sum, item) => sum + (item.price ?? 0), 0)
  return {
    rows,
    items,
    total,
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
    isFull: rows.length >= foodItemLimits.perMeal,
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

export type MealFoods = ReturnType<typeof useMealFoods>
