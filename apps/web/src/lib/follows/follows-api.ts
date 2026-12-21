import type { Store, WirePublicKey } from '@shizuku86/e2ee'
import { apiJson, SESSION_CHANGED } from '../api/api-request'
import type { Person } from '../shelf/person'
import { syncShelfWith } from '../shelf/sync-shelf'

import { textOf } from '../text/text'
import followsText from '../../text/follows.gen'

const say = textOf(followsText)
// Follows (docs/e2ee-design.md 4.9). Following asks; the person followed
// accepts. Accepted followers can read the followee's shelf: the books'
// public side (title, authors, cover, status, rating), encrypted in the
// followee's followers audience. Reading notes, prices, places and notes
// stay in the private library.

/**
 * The account a request acts as: an added account's ID (sent as
 * `X-Persona`), or undefined for the main account.
 */
export type Acting = string | undefined

function api<T>(
  path: string,
  init: { method?: string; user?: string; persona?: Acting } = {},
): Promise<T> {
  return apiJson<T>(`/follows${path}`, init, {
    messages: { 409: SESSION_CHANGED() },
    fallback: say('follows-api.fallback'),
  })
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

/** Stops following `id` on the server (see `unfollow`, which also forgets their shelf). */
export function deleteFollowing(user: string, id: string, persona?: Acting) {
  return api(`/following/${encodeURIComponent(id)}`, {
    method: 'DELETE',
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
  shelf: (() => Promise<string>) | undefined,
  sleep?: () => Promise<string | null>,
  /** An added account: its store and followers. */
  persona?: Acting,
) {
  return syncShelfWith(
    store,
    hasAudience,
    shelf,
    { listPeople: () => listPeople(persona), fetchKey },
    sleep,
  )
}
