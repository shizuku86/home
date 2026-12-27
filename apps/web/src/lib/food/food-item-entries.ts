import { SealedEntries } from '../sealed-records/sealed-entries'
import type { SealedChange } from '../sealed-records/sealed-entries'
import { FoodTampered } from './food-tampered'
import { FOOD_ITEM_KIND, foodItemFieldsOf, isDrink } from './food-items'
import type { FoodItemStore, StoredFoodItem } from './food-items'

/** One stored food, refused when it is not one this page wrote. */
export function parseStoredFoodItem(json: string): StoredFoodItem {
  const value = JSON.parse(json) as Partial<StoredFoodItem>
  const fields = foodItemFieldsOf(value)
  if (
    value.schema !== 1 ||
    !fields ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new FoodTampered('a stored food is not readable')
  return {
    schema: 1,
    ...fields,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}

/** The reusable foods of the food space. */
export class FoodItemEntries extends SealedEntries<
  StoredFoodItem,
  typeof FOOD_ITEM_KIND
> {
  constructor(store: FoodItemStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [FOOD_ITEM_KIND],
      parse: (json) => parseStoredFoodItem(json),
      tampered: () =>
        new FoodTampered('the stored foods do not match their signed index'),
    })
  }

  /** The foods in the order of their names, then the drinks. */
  sorted() {
    return this.live().sort(
      ([a, x], [b, y]) =>
        Number(isDrink(x.value)) - Number(isDrink(y.value)) ||
        x.value.name.localeCompare(y.value.name, 'ja') ||
        (a < b ? -1 : 1),
    )
  }

  write(
    id: string,
    version: bigint,
    value?: StoredFoodItem,
  ): SealedChange<StoredFoodItem, typeof FOOD_ITEM_KIND> {
    return { id, kind: FOOD_ITEM_KIND, expectedVersion: version, value }
  }
}
