import { RecordRefused } from '../sealed-records/record-refused'
import { foodItemFieldsOf } from './food-items'
import { mealFromInbox } from './inbox-meal'
import type { SealedFoodItems } from './sealed-food-items'

// The inbox (docs/food-inbox.md): foods and meals an assistant such as ChatGPT
// put in with the write-only key, sealed by the server to this user's receiving
// key. Opened here and moved into the records, then deleted from the
// inbox. See apps/api/src/inbox.

export interface InboxItem {
  id: string
  keyVersion: number
  /** The sealed box, unpadded base64url. */
  sealed: string
  createdAt: number
}

export interface FoodInbox {
  list: () => Promise<InboxItem[]>
  remove: (id: string) => Promise<void>
  /** Opens a sealed box with this user's keys; throws when it is not theirs. */
  open: (sealed: Uint8Array) => Uint8Array
}

function bytesOf(base64url: string) {
  const plain = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(plain, (char) => char.charCodeAt(0))
}

/** What a sealed item says; undefined when it is not one of ours. */
function readItem(plain: Uint8Array) {
  try {
    return JSON.parse(new TextDecoder().decode(plain)) as {
      type?: unknown
      food?: unknown
      meal?: unknown
    } | null
  } catch {
    return undefined
  }
}

/** How many of each came in. */
export interface Moved {
  foods: number
  meals: number
}

/**
 * Moves what came into いつもの食べ物 and the meals, oldest first: how many
 * were added. The foods go first, so a meal finds one sent beside it.
 * Each is added under the inbox item's own id, so a second tab moving the
 * same one adds nothing. One that does not open with these keys (sealed
 * to keys since replaced, or another account's) is left; one that opens
 * but holds nothing it can keep is dropped.
 */
export async function moveFoodInbox(
  items: Pick<SealedFoodItems, 'add' | 'list'>,
  /** Records a meal under an id; sent again, nothing is added. */
  addMeal: (id: string, meal: object) => Promise<unknown>,
  inbox: FoodInbox,
): Promise<Moved> {
  const moved: Moved = { foods: 0, meals: 0 }
  const meals: { id: string; meal: unknown }[] = []
  for (const item of await inbox.list()) {
    let plain: Uint8Array
    try {
      plain = inbox.open(bytesOf(item.sealed))
    } catch {
      continue
    }
    const value = readItem(plain)
    if (value?.type === 'meal') {
      meals.push({ id: item.id, meal: value.meal })
      continue
    }
    const food =
      value?.type === 'food' ? foodItemFieldsOf(value.food) : undefined
    if (food) {
      await items.add(item.id, food)
      moved.foods += 1
    }
    await inbox.remove(item.id)
  }
  if (!meals.length) return moved
  const usuals = await items.list()
  for (const { id, meal } of meals) {
    const fields = mealFromInbox(meal, usuals)
    if (fields)
      try {
        await addMeal(id, fields)
        moved.meals += 1
      } catch (cause) {
        // Refused for what it says: it never could be kept. Any other
        // failure leaves it for the next time.
        if (!(cause instanceof RecordRefused)) throw cause
      }
    await inbox.remove(id)
  }
  return moved
}
