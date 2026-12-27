import { useSpaceRecords } from '#/components/records/use-space-records'
import { foodRoute } from '#/lib/food'
import type { SealedFood } from '#/lib/sealed-food'
import type { SealedFoodItems } from '#/lib/food/sealed-food-items'

const pick = (engine: SealedFood) => engine.items
const load = (items: SealedFoodItems) => items.list()

/** いつもの食べ物 of the records open now, and the changes to them. */
export function useFoodItems() {
  const { data, ...rest } = useSpaceRecords({ route: foodRoute, pick, load })
  return { foods: data, ...rest }
}
