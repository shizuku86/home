import { textOf } from '../text/text'
import mealsText from '../../text/meals.gen'
import { eatenAs, foodItemLimits, isDrink, mealItemsOf } from './food-items'
import type { FoodItem, MealItem } from './food-items'
import { isMealKind } from './meal-kinds'
import { scaledNutrients } from './nutrients'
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
  nutrientSource?: string
  /** The amount is the assistant's, not the user's. */
  quantityAssumed?: boolean
  /** The nutrients are from the user's label, not searched. */
  nutrientsFromLabel?: boolean
  /** The dish it is in; its amount is then always said. */
  dish?: string
}

interface InboxMeal {
  recordedOn: string
  foods: (InboxFood | null)[]
  note?: string
  mealKind?: string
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
  if (food.quantityAssumed) return true
  const unit = food.unit ?? ''
  if (isDrink(usual))
    return (food.ml ?? usual.ml) === usual.ml && !isMeasure(unit)
  if (food.ml !== undefined) return false
  // 2 of a food kept as 50 g is not 2 g: the unit must be the same.
  return food.quantity === undefined
    ? !unit || unit === usual.unit
    : unit === usual.unit
}

/**
 * How many times what `food` says its nutrients are for was eaten; undefined
 * when the two cannot be told apart (1 パック against 50 g).
 */
function ratioOf(eaten: MealItem, food: InboxFood) {
  const quantity = food.quantity ?? 1
  if (eaten.ml !== undefined && food.ml !== undefined)
    return (eaten.ml * eaten.quantity) / (food.ml * quantity)
  if (food.quantity === undefined) return 1
  if (eaten.ml !== undefined)
    return isMeasure(food.unit ?? '') ? undefined : eaten.quantity / quantity
  return food.ml === undefined && (food.unit ?? '') === eaten.unit
    ? eaten.quantity / quantity
    : undefined
}

/**
 * What was eaten of a usual food, with what the assistant found of it: the
 * nutrients registered go first and those found fill in the rest, but a
 * label's go before both. undefined when what was found is all there is to
 * keep and is for another amount.
 */
function filledIn(food: InboxFood, usual: FoodItem, said: Nutrients) {
  const eaten = eatenAs(
    usual,
    (food.quantityAssumed ? undefined : food.quantity) ?? usual.quantity,
  )
  const price = food.price ?? eaten.price
  if (!Object.keys(said).length) return { ...eaten, price }
  const ratio = ratioOf(eaten, food)
  if (ratio === undefined)
    return usual.nutrients && !food.nutrientsFromLabel
      ? { ...eaten, price }
      : undefined
  const found = scaledNutrients(said, ratio)
  const own = eaten.nutrients ?? {}
  const sources = food.nutrientsFromLabel
    ? [food.nutrientSource, eaten.nutrientSource]
    : [eaten.nutrientSource, food.nutrientSource]
  const nutrientSource = [...new Set(sources.filter(Boolean))]
    .join(say('food-inbox.between'))
    .slice(0, foodItemLimits.nutrientSource)
  return {
    ...eaten,
    price,
    nutrients: food.nutrientsFromLabel
      ? { ...own, ...found }
      : { ...found, ...own },
    ...(nutrientSource ? { nutrientSource } : {}),
  }
}

/** A food as the meal keeps it; undefined when only its name is known. */
function itemOf(food: InboxFood, usuals: FoodItem[]): MealItem | undefined {
  const same = usuals.filter((usual) => isSame(food, usual))
  const said = Object.fromEntries(
    Object.entries(food.nutrients ?? {}).filter(([, value]) => value !== null),
  ) as Nutrients
  // Two of one name (麦茶 500ml and 600ml): which is not known.
  const filled = same.length === 1 ? filledIn(food, same[0], said) : undefined
  if (filled) return filled
  const more = {
    itemId: null,
    name: food.name,
    // One serving, as is usually had, costs what it usually does.
    price:
      food.price ??
      (food.quantityAssumed && same.length === 1 ? same[0].price : null),
    ...(food.ml === undefined ? {} : { ml: food.ml }),
    ...(Object.keys(said).length
      ? { nutrients: said, nutrientSource: food.nutrientSource }
      : {}),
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
  const read = foods.map((food) => {
    const item = itemOf(food, usuals)
    return item && food.dish !== undefined ? { ...item, dish: food.dish } : item
  })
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
    ...(isMealKind(meal.mealKind) ? { mealKind: meal.mealKind } : {}),
    items: items ?? [],
  }
}
