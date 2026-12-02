import type { Store, WirePublicKey } from '@shizuku86/e2ee'
import { apiOrigin } from './auth-client'
import type { BookView } from './sealed-books'
import { syncShelfWith } from './shelf'
import type { Person } from './shelf'

// Follows and shelves (docs/e2ee-design.md 4.9). Following asks; the
// person followed accepts. Accepted followers can read the followee's
// shelf: the books' public side (title, authors, cover, status, rating),
// encrypted in the followee's followers audience. Reading notes, prices,
// places and notes stay in the private library.

export type { Person, Relation, ShelfBook } from './shelf'
export { readShelf, shelfOf } from './shelf'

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
