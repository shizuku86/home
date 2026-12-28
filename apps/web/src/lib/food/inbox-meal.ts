import { textOf } from '../text/text'
import mealsText from '../../text/meals.gen'
import { eatenAs, foodItemLimits, isDrink, mealItemsOf } from './food-items'
import type { FoodItem, MealItem } from './food-items'
import type { Nutrient, Nutrients } from './nutrients'

const say = textOf(mealsText)

// A meal an assistant put in the inbox (docs/food-inbox.md), made into a
// meal record on the device. The assistant cannot read いつもの食べ物, so
// what it left out of a food of the same name is filled in here.

/** A food as the API lets it in (apps/api/src/inbox/meal-fields.ts). */
interface InboxFood {
  name: string
  quantity?: number
  unit?: string
  price?: number | null
  ml?: number
  nutrients?: Partial<Record<Nutrient, number | null>>
}

interface InboxMeal {
  recordedOn: string
  foods: (InboxFood | null)[]
  note?: string
  price?: number | null
}

/** A name as it is compared: ﾅｯﾄｳ is ナットウ, spaces and case aside. */
const plainName = (name: string) =>
  name.normalize('NFKC').toLowerCase().replace(/\s/g, '')

/** Units that say how much, not how many: 500 ml is not 500 bottles. */
const isMeasure = (unit: string) => /^(ml|l|cc|dl|g|kg|mg)$/i.test(unit)

/** Whether `usual` is what was eaten, its amount said in the same terms. */
function isSame(food: InboxFood, usual: FoodItem) {
  if (plainName(food.name) !== plainName(usual.name)) return false
  const unit = food.unit ?? ''
  if (isDrink(usual))
    return (food.ml ?? usual.ml) === usual.ml && !isMeasure(unit)
  if (food.ml !== undefined) return false
  // 2 of a food kept as 50 g is not 2 g: the unit must be the same.
  return food.quantity === undefined
    ? !unit || unit === usual.unit
    : unit === usual.unit
}

/** A food as the meal keeps it; undefined when only its name is known. */
function itemOf(food: InboxFood, usuals: FoodItem[]): MealItem | undefined {
  const same = usuals.filter((usual) => isSame(food, usual))
  const said = Object.fromEntries(
    Object.entries(food.nutrients ?? {}).filter(([, value]) => value !== null),
  ) as Nutrients
  // Two of one name (麦茶 500ml and 600ml): which is not known.
  if (same.length === 1) {
    const eaten = eatenAs(same[0], food.quantity ?? same[0].quantity)
    const nutrients = { ...eaten.nutrients, ...said }
    return {
      ...eaten,
      price: food.price ?? eaten.price,
      ...(Object.keys(nutrients).length ? { nutrients } : {}),
    }
  }
  const more = {
    itemId: null,
    name: food.name,
    price: food.price ?? null,
    ...(food.ml === undefined ? {} : { ml: food.ml }),
    ...(Object.keys(said).length ? { nutrients: said } : {}),
  }
  if (food.quantity !== undefined)
    return { ...more, quantity: food.quantity, unit: food.unit ?? '' }
  if (food.ml !== undefined) return { ...more, quantity: 1, unit: '' }
  if (food.price != null || Object.keys(said).length)
    return {
      ...more,
      quantity: 1,
      unit: food.unit || say('food-inbox.serving'),
    }
  return undefined
}

/**
 * The fields of the meal record: foods with an amount as its foods, the
 * rest (and the note) in words. undefined when it is not a meal.
 */
export function mealFromInbox(value: unknown, usuals: FoodItem[]) {
  const meal = value as Partial<InboxMeal> | null | undefined
  if (!meal || !Array.isArray(meal.foods) || !meal.recordedOn) return undefined
  const foods = meal.foods.filter(
    (food) => typeof food?.name === 'string',
  ) as InboxFood[]
  const read = foods.map((food) => itemOf(food, usuals))
  // Foods that cannot be kept as such are not lost: they stay as words.
  const items = mealItemsOf(read.filter((item) => item !== undefined))
  const words = foods
    .filter((_, index) => !items || !read[index])
    .map((food) => food.name)
  const total = (items ?? []).reduce((sum, item) => sum + (item.price ?? 0), 0)
  return {
    content: [words.join(say('food-inbox.between')), meal.note]
      .filter(Boolean)
      .join('\n'),
    amount: Math.min(meal.price ?? total, foodItemLimits.price),
    recordedOn: meal.recordedOn,
    items: items ?? [],
  }
}
