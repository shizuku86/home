import type { Store, WirePublicKey } from '@shizuku86/e2ee'
import { apiOrigin } from './auth-client'
import type { BookView } from './sealed-books'
import { readShelves, syncShelfWith } from './shelf'
import type { Person, ShelfBook } from './shelf'

// Follows and shelves (docs/e2ee-design.md 4.9). Following asks; the
// person followed accepts. Accepted followers can read the followee's
// shelf: the books' public side (title, authors, cover, status, rating),
// encrypted in the followee's followers audience. Reading notes, prices,
// places and notes stay in the private library.

export type { Person, Relation, ShelfBook } from './shelf'
export { readShelf, shelfBooks, shelfOf } from './shelf'

export class FollowError extends Error {}

async function api<T>(
  path: string,
  init: { method?: string; user?: string } = {},
): Promise<T> {
  const response = await fetch(`${apiOrigin}/api/v1/follows${path}`, {
    method: init.method ?? 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: init.user ? { 'X-Expected-User': init.user } : {},
  })
  if (!response.ok)
    throw new FollowError(
      response.status === 409
        ? '別の画面でログインが変わりました。ページを開き直してください。'
        : '処理できませんでした。通信を確かめて、もう一度お試しください。',
    )
  return (await response.json()) as T
}

export async function listPeople() {
  return (await api<{ people: Person[] }>('/people')).people
}

export function fetchKey(id: string) {
  return api<WirePublicKey>(`/people/${encodeURIComponent(id)}/key`)
}

/** Asks to follow `person`, keeping their keys as first seen (4.0). */
export async function follow(store: Store, user: string, person: Person) {
  await store.pinContact(person.id, person.name, await fetchKey(person.id))
  await api(`/following/${encodeURIComponent(person.id)}`, {
    method: 'PUT',
    user,
  })
}

export function unfollow(user: string, id: string) {
  shelves.delete(shelfKey(user, id))
  return api(`/following/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    user,
  })
}

export async function accept(store: Store, user: string, person: Person) {
  await store.pinContact(person.id, person.name, await fetchKey(person.id))
  await api(`/followers/${encodeURIComponent(person.id)}`, {
    method: 'PUT',
    user,
  })
}

export function removeFollower(user: string, id: string) {
  return api(`/followers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    user,
  })
}

/** Syncs the followers and their shelf (see `syncShelfWith`). */
export function syncFollowers(
  store: Store,
  hasAudience: boolean,
  books: () => Promise<BookView[]>,
) {
  return syncShelfWith(store, hasAudience, books, { listPeople, fetchKey })
}

// Shelves already opened in this tab, kept in memory only (never stored):
// a shelf shows at once while a fresh copy is read. Keyed by the viewer
// too, so another login in the tab sees none of them.
const shelves = new Map<string, ShelfBook[] | null>()
let people: { viewer: string; list: Person[] } | undefined
const shelfKey = (viewer: string, owner: string) => `${viewer}
${owner}`

/** The shelf last read for `owner`: null if none was shared, undefined if not read. */
export function cachedShelf(viewer: string, owner: string) {
  return shelves.get(shelfKey(viewer, owner))
}

export function cachedPeople(viewer: string) {
  return people?.viewer === viewer ? people.list : undefined
}

/** `listPeople`, remembered for the shelf pages. */
export async function loadPeople(viewer: string) {
  const list = await listPeople()
  people = { viewer, list }
  return list
}

/**
 * Reads the shelves of `owners` (one list of audiences, the shelves side by
 * side) and remembers them; null for an owner who shares none.
 */
export async function loadShelves(
  store: Store,
  viewer: string,
  owners: string[],
) {
  if (!owners.length) return new Map<string, ShelfBook[] | null>()
  const read = await readShelves(store, owners)
  const result = new Map<string, ShelfBook[] | null>()
  for (const owner of owners) {
    const books = read.get(owner) ?? null
    shelves.set(shelfKey(viewer, owner), books)
    result.set(owner, books)
  }
  return result
}
