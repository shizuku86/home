import type { ShelfBook } from './shelf-book'

/**
 * Shelves read in this tab, in memory only: null for an owner who shares
 * none. Keyed by viewer and owner. A read that began before `forget` (an
 * unfollow, say) writes nothing when it ends.
 */
export function createShelfCache() {
  const shelves = new Map<string, ShelfBook[] | null>()
  const generations = new Map<string, number>()
  const key = (viewer: string, owner: string) => `${viewer}\n${owner}`
  const generation = (k: string) => generations.get(k) ?? 0
  return {
    get: (viewer: string, owner: string) => shelves.get(key(viewer, owner)),
    forget(viewer: string, owner: string) {
      const k = key(viewer, owner)
      shelves.delete(k)
      generations.set(k, generation(k) + 1)
    },
    /** Reads with `read`; keeps what it gives unless forgotten meanwhile. */
    async load(
      viewer: string,
      owners: string[],
      read: (owners: string[]) => Promise<Map<string, ShelfBook[]>>,
    ) {
      const started = new Map(
        owners.map((owner) => [owner, generation(key(viewer, owner))]),
      )
      const found = owners.length ? await read(owners) : new Map()
      const result = new Map<string, ShelfBook[] | null>()
      for (const owner of owners) {
        const k = key(viewer, owner)
        if (generation(k) !== started.get(owner)) continue
        const books = (found.get(owner) as ShelfBook[] | undefined) ?? null
        shelves.set(k, books)
        result.set(owner, books)
      }
      return result
    },
  }
}
