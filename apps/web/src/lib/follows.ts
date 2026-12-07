import type { Store, WirePublicKey } from '@shizuku86/e2ee'
import { apiOrigin } from './auth-client'
import type { BookView } from './books/book-view'
import type { Person } from './shelf/person'
import { readShelves } from './shelf/read-shelves'
import { createShelfCache } from './shelf/shelf-cache'
import { syncShelfWith } from './shelf/sync-shelf'

// Follows and shelves (docs/e2ee-design.md 4.9). Following asks; the
// person followed accepts. Accepted followers can read the followee's
// shelf: the books' public side (title, authors, cover, status, rating),
// encrypted in the followee's followers audience. Reading notes, prices,
// places and notes stay in the private library.

export type { Person, Relation } from './shelf/person'
export type { ShelfBook } from './shelf/shelf-book'
export { readShelf } from './shelf/read-shelves'
export { readSleep } from './shelf/read-sleep'
export { shelfBooks } from './shelf/shelf-books'
export { shelfOf } from './shelf/shelf-of'

export class FollowError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

/**
 * The account a request acts as: an added account's ID (sent as
 * `X-Persona`), or undefined for the main account.
 */
export type Acting = string | undefined

async function api<T>(
  path: string,
  init: { method?: string; user?: string; persona?: Acting } = {},
): Promise<T> {
  const response = await fetch(`${apiOrigin}/api/v1/follows${path}`, {
    method: init.method ?? 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(init.user ? { 'X-Expected-User': init.user } : {}),
      ...(init.persona ? { 'X-Persona': init.persona } : {}),
    },
  })
  if (!response.ok)
    throw new FollowError(
      response.status === 409
        ? '別の画面でログインが変わりました。ページを開き直してください。'
        : '処理できませんでした。通信を確かめて、もう一度お試しください。',
      response.status,
    )
  return (await response.json()) as T
}

export async function listPeople(persona?: Acting) {
  return (await api<{ people: Person[] }>('/people', { persona })).people
}

export function fetchKey(id: string) {
  return api<WirePublicKey>(`/people/${encodeURIComponent(id)}/key`)
}

/** Asks to follow `person`, keeping their keys as first seen (4.0). */
export async function follow(
  store: Store,
  user: string,
  person: Person,
  persona?: Acting,
) {
  await store.pinContact(person.id, person.name, await fetchKey(person.id))
  await api(`/following/${encodeURIComponent(person.id)}`, {
    method: 'PUT',
    user,
    persona,
  })
}

export async function unfollow(user: string, id: string, persona?: Acting) {
  // Before and after: a read already under way must not bring it back.
  const viewer = persona ?? user
  shelves.forget(viewer, id)
  await api(`/following/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    user,
    persona,
  })
  shelves.forget(viewer, id)
}

export async function accept(
  store: Store,
  user: string,
  person: Person,
  persona?: Acting,
) {
  await store.pinContact(person.id, person.name, await fetchKey(person.id))
  await api(`/followers/${encodeURIComponent(person.id)}`, {
    method: 'PUT',
    user,
    persona,
  })
}

export function removeFollower(user: string, id: string, persona?: Acting) {
  return api(`/followers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    user,
    persona,
  })
}

/** Syncs the followers and their shelf (see `syncShelfWith`). */
export function syncFollowers(
  store: Store,
  hasAudience: boolean,
  books: (() => Promise<BookView[]>) | undefined,
  sleep?: () => Promise<string | null>,
  /** An added account: its store, followers and shelf. */
  persona?: Acting,
) {
  return syncShelfWith(
    store,
    hasAudience,
    books,
    { listPeople: () => listPeople(persona), fetchKey },
    sleep,
    persona,
  )
}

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
