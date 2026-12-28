import { useSpaceRecords } from '#/components/records/use-space-records'
import { foodRoute } from '#/lib/food'
import type { Moved } from '#/lib/food/food-inbox'
import type { SealedFood } from '#/lib/sealed-food'

const none: Moved = { foods: 0, meals: 0 }

type FoodItems = SealedFood['items']

const pick = (engine: SealedFood) => engine.items

/**
 * Reads them after moving in what came from ChatGPT (food-inbox.ts). The
 * inbox not read (offline, say) leaves the list as it is.
 */
async function load(items: FoodItems) {
  const moved = await items.moveInbox().catch(() => none)
  return { foods: await items.list(), moved }
}

/**
 * いつもの食べ物 of the records open now, and the changes to them; `moved`,
 * how many came from ChatGPT as they were read.
 */
export function useFoodItems() {
  const { data, ...rest } = useSpaceRecords({ route: foodRoute, pick, load })
  return { foods: data?.foods, moved: data?.moved ?? none, ...rest }
}
