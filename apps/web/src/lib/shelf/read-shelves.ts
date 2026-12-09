import type { Store } from '@shizuku86/e2ee'
import type { Shelf } from './shelf-book'
import { SHELF, liveItem } from './shelf-items'
import { shelfViewOf } from '../../../../shared/list-view'

export type ShelfReader = Pick<Store, 'readAudience' | 'listAudiences'>

async function shelfIn(
  store: ShelfReader,
  audience: Awaited<ReturnType<Store['listAudiences']>>[number],
): Promise<Shelf | undefined> {
  const content = await store.readAudience(audience.id, audience)
  const item = liveItem(content.items, SHELF)
  if (!item) return undefined
  const parsed = JSON.parse(item.json) as Partial<Shelf>
  if (parsed.shelf !== 1 || !Array.isArray(parsed.books)) return undefined
  const view = shelfViewOf(parsed.view)
  return { shelf: 1, books: parsed.books, view }
}

/**
 * The shelves of everyone who shares one with this user (of `ownerIds`
 * only, if given), read together: the audiences are listed once and the
 * shelves fetched side by side.
 */
export async function readShelves(store: ShelfReader, ownerIds?: string[]) {
  const wanted = ownerIds && new Set(ownerIds)
  const audiences = (await store.listAudiences()).filter(
    (a) => !a.owned && (!wanted || wanted.has(a.ownerId)),
  )
  const shelves = new Map<string, Shelf>()
  await Promise.all(
    audiences.map(async (audience) => {
      const shelf = await shelfIn(store, audience)
      if (shelf && !shelves.has(audience.ownerId))
        shelves.set(audience.ownerId, shelf)
    }),
  )
  return shelves
}

/** `ownerId`'s shelf, if they accepted this user; undefined otherwise. */
export async function readShelf(store: ShelfReader, ownerId: string) {
  return (await readShelves(store, [ownerId])).get(ownerId)
}
