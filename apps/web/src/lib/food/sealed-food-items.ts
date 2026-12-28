// いつもの食べ物 in encrypted storage: one item per food, of kind
// `foodItem`, in the food space beside the meals (docs/meals.md).

import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { textOf } from '../text/text'
import mealsText from '../../text/meals.gen'
import { FoodItemEntries } from './food-item-entries'
import { foodItemFieldsOf } from './food-items'
import type { FoodItem, FoodItemStore, StoredFoodItem } from './food-items'

const say = textOf(mealsText)

const itemOf = (id: string, item: StoredFoodItem): FoodItem => ({
  id,
  name: item.name,
  quantity: item.quantity,
  unit: item.unit,
  price: item.price,
  ...(item.ml === undefined ? {} : { ml: item.ml }),
  ...(item.nutrients ? { nutrients: item.nutrients } : {}),
  ...(item.nutrientSource ? { nutrientSource: item.nutrientSource } : {}),
  createdAt: isoOf(item.createdAt),
  updatedAt: isoOf(item.updatedAt),
})

function fieldsOf(input: unknown) {
  const fields = foodItemFieldsOf(input)
  if (!fields) throw new RecordRefused(say('food-items.refused-invalid'))
  return fields
}

export function createSealedFoodItems(deps: {
  store: FoodItemStore
  audienceId: string
  now?: () => number
}) {
  const now = deps.now ?? (() => Date.now())
  const entries = new FoodItemEntries(deps.store, deps.audienceId)

  /** Every food in the order of their names, then the drinks. */
  async function list(): Promise<FoodItem[]> {
    await entries.refresh()
    return entries.sorted().map(([id, e]) => itemOf(id, e.value))
  }

  /** Keeps a new food; sent again with the same `id`, nothing is added. */
  async function add(id: string, input: unknown): Promise<FoodItem> {
    const fields = fieldsOf(input)
    await entries.refresh()
    return entries.change(() => {
      const written = entries.get(id)
      if (written)
        return { changes: [], result: () => itemOf(id, written.value) }
      const at = now()
      const next: StoredFoodItem = {
        schema: 1,
        ...fields,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [entries.write(id, 0n, next)],
        result: () => itemOf(id, next),
      }
    })
  }

  /** Rewrites a food, unless it changed since `seen` was read. */
  async function update(seen: FoodItem, input: unknown): Promise<FoodItem> {
    const fields = fieldsOf(input)
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('food-items.refused-not-found'))
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(say('food-items.refused-changed'))
      // Written whole: a nutrient (or the ml) taken out does not stay.
      const next: StoredFoodItem = {
        schema: 1,
        ...fields,
        createdAt: entry.value.createdAt,
        updatedAt: nextUpdated(now(), entry.value.updatedAt),
      }
      return {
        changes: [entries.write(seen.id, entry.version, next)],
        result: () => itemOf(seen.id, next),
      }
    })
  }

  /** Deletes a food; the meals it was eaten at keep their copy. */
  async function remove(seen: FoodItem): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('food-items.refused-not-found'))
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(say('food-items.refused-changed'))
      return {
        changes: [entries.write(seen.id, entry.version)],
        result: () => undefined,
      }
    })
  }

  return { list, add, update, remove }
}

export type SealedFoodItems = ReturnType<typeof createSealedFoodItems>
