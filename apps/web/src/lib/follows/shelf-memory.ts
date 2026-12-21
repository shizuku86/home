import type { Store } from '@shizuku86/e2ee'
import type { Acting } from './follows-api'
import { listPeople } from './follows-api'
import type { Person } from '../shelf/person'
import { readShelves } from '../shelf/read-shelves'
import { createShelfCache } from '../shelf/shelf-cache'

// Shelves already opened in this tab, kept in memory only (never stored):
// a shelf shows at once while a fresh copy is read. Keyed by the viewer
// too, so another login in the tab sees none of them.
const shelves = createShelfCache()
let people: { viewer: string; list: Person[] } | undefined

/** The shelf last read for `owner`: null if none was shared, undefined if not read. */
export function cachedShelf(viewer: string, owner: string) {
  return shelves.get(viewer, owner)
}

export function cachedPeople(viewer: string) {
  return people?.viewer === viewer ? people.list : undefined
}

/**
 * `listPeople`, remembered for the shelf pages. `viewer` is the account
 * looking: the user's ID for the main one, else the added account's.
 */
export async function loadPeople(viewer: string, persona?: Acting) {
  const list = await listPeople(persona)
  people = { viewer, list }
  return list
}

/**
 * Reads the shelves of `owners` (one list of audiences, the shelves side by
 * side) and remembers them; null for an owner who shares none. An owner
 * unfollowed meanwhile is left out.
 */
export function loadShelves(store: Store, viewer: string, owners: string[]) {
  return shelves.load(viewer, owners, (list) => readShelves(store, list))
}

/** Drops `owner`'s shelf as `viewer` saw it (they stopped following). */
export function forgetShelf(viewer: string, owner: string) {
  shelves.forget(viewer, owner)
}
