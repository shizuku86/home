import type { SealedStore } from '../sealed-records/sealed-store'

// いつもの食べ物 (docs/meals.md): a food eaten again and again, such as
// 納豆 50g, kept once and chosen when a meal is recorded. A meal keeps a
// copy of what was chosen (`MealItem`), so changing or deleting the food
// later leaves the meals recorded as they were.

/** The kind of a reusable food among the food space's encrypted items. */
export const FOOD_ITEM_KIND = 19

export const foodItemLimits = {
  name: 100,
  unit: 10,
  quantity: 100_000,
  price: 100_000_000,
  /** Foods chosen for one meal. */
  perMeal: 30,
} as const

export interface FoodItemFields {
  name: string
  /** How much is usually eaten, in `unit`: 50 (g), 1 (個). */
  quantity: number
  /** Such as g, ml, 個, 杯; may be empty. */
  unit: string
  /** What that much costs, in yen; null when not known. */
  price: number | null
}

export interface StoredFoodItem extends FoodItemFields {
  schema: 1
  createdAt: number
  updatedAt: number
}

export interface FoodItem extends FoodItemFields {
  id: string
  createdAt: string
  updatedAt: string
}

/** A food as eaten at one meal: copied from the food, its amount as eaten. */
export interface MealItem extends FoodItemFields {
  /** The food it was chosen from (null once there is none to name). */
  itemId: string | null
}

export type FoodItemStore = SealedStore<typeof FOOD_ITEM_KIND>

/** A quantity: above 0, at most 2 places after the point. */
const isQuantity = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value > 0 &&
  value <= foodItemLimits.quantity &&
  Math.abs(Math.round(value * 100) - value * 100) < 1e-6

const isPrice = (value: unknown): value is number | null =>
  value === null ||
  (typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= foodItemLimits.price)

/** The fields of a food, checked and trimmed; undefined when not keepable. */
export function foodItemFieldsOf(input: unknown): FoodItemFields | undefined {
  if (!input || typeof input !== 'object') return undefined
  const value = input as Record<string, unknown>
  const name = typeof value.name === 'string' ? value.name.trim() : ''
  const unit = typeof value.unit === 'string' ? value.unit.trim() : undefined
  const price = value.price ?? null
  if (
    !name ||
    name.length > foodItemLimits.name ||
    unit === undefined ||
    unit.length > foodItemLimits.unit ||
    !isQuantity(value.quantity) ||
    !isPrice(price)
  )
    return undefined
  return { name, quantity: value.quantity, unit, price }
}

/** The foods of a meal, checked; undefined when any is not keepable. */
export function mealItemsOf(value: unknown): MealItem[] | undefined {
  if (!Array.isArray(value) || value.length > foodItemLimits.perMeal)
    return undefined
  const items: MealItem[] = []
  for (const item of value) {
    const fields = foodItemFieldsOf(item)
    const itemId = (item as { itemId?: unknown } | null)?.itemId ?? null
    if (!fields || (itemId !== null && typeof itemId !== 'string'))
      return undefined
    items.push({ itemId, ...fields })
  }
  return items
}

/** 50g, 1個, 2: a quantity with its unit. */
export const quantityText = (item: Pick<FoodItemFields, 'quantity' | 'unit'>) =>
  `${item.quantity.toLocaleString('ja-JP', { maximumFractionDigits: 2 })}${item.unit}`

/** A food as eaten in `quantity`: its price in step with the amount. */
export function eatenAs(item: FoodItem | MealItem, quantity: number): MealItem {
  const from = item.quantity
  return {
    itemId: 'id' in item ? item.id : item.itemId,
    name: item.name,
    unit: item.unit,
    quantity,
    price:
      item.price === null ? null : Math.round((item.price * quantity) / from),
  }
}

/** What a meal was: its foods (納豆 50g、ご飯 150g), then what was written. */
export function mealText(meal: { content: string; items?: MealItem[] }) {
  const foods = (meal.items ?? [])
    .map((item) => `${item.name} ${quantityText(item)}`)
    .join('、')
  return [foods, meal.content].filter(Boolean).join('\n')
}
