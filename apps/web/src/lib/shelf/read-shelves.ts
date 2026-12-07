import type { Store } from '@shizuku86/e2ee'
import type { Shelf, ShelfBook } from './shelf-book'
import { SHELF, liveItem } from './shelf-items'

export type ShelfReader = Pick<Store, 'readAudience' | 'listAudiences'>

async function shelfIn(
  store: ShelfReader,
  audience: Awaited<ReturnType<Store['listAudiences']>>[number],
) {
  const content = await store.readAudience(audience.id, audience)
  const item = liveItem(content.items, SHELF)
  if (!item) return undefined
  const parsed = JSON.parse(item.json) as Partial<Shelf>
  return parsed.shelf === 1 && Array.isArray(parsed.books)
    ? parsed.books
    : undefined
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
  const shelves = new Map<string, ShelfBook[]>()
  await Promise.all(
    audiences.map(async (audience) => {
      const books = await shelfIn(store, audience)
      if (books && !shelves.has(audience.ownerId))
        shelves.set(audience.ownerId, books)
    }),
  )
  return shelves
}

/** `ownerId`'s shelf, if they accepted this user; undefined otherwise. */
export async function readShelf(store: ShelfReader, ownerId: string) {
  return (await readShelves(store, [ownerId])).get(ownerId)
}
