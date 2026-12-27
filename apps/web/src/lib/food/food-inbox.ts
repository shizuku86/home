import { foodItemFieldsOf } from './food-items'
import type { SealedFoodItems } from './sealed-food-items'

// The inbox (docs/food-inbox.md): foods an assistant such as ChatGPT put in
// with the write-only key, sealed by the server to this user's receiving
// key. Opened here and moved into いつもの食べ物, then deleted from the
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

/** What a sealed item says: the food in it, or undefined when none. */
function foodIn(plain: Uint8Array) {
  try {
    const value = JSON.parse(new TextDecoder().decode(plain)) as {
      type?: unknown
      food?: unknown
    }
    return value.type === 'food' ? foodItemFieldsOf(value.food) : undefined
  } catch {
    return undefined
  }
}

/**
 * Moves what came into いつもの食べ物, oldest first: how many were added.
 * Each is added under the inbox item's own id, so a second tab moving the
 * same one adds nothing. One that does not open with these keys (sealed
 * to keys since replaced, or another account's) is left; one that opens
 * but holds no food it can keep is dropped.
 */
export async function moveFoodInbox(
  items: Pick<SealedFoodItems, 'add'>,
  inbox: FoodInbox,
) {
  let added = 0
  for (const item of await inbox.list()) {
    let plain: Uint8Array
    try {
      plain = inbox.open(bytesOf(item.sealed))
    } catch {
      continue
    }
    const food = foodIn(plain)
    if (food) {
      await items.add(item.id, food)
      added += 1
    }
    await inbox.remove(item.id)
  }
  return added
}
