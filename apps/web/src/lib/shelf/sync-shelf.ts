import type { Store, WirePublicKey } from '@shizuku86/e2ee'
import type { BookView } from '../books/book-view'
import type { Person } from './person'
import { SHELF, SLEEP, liveItem } from './shelf-items'
import { shelfOf } from './shelf-of'

// No network here, so the rules can be tested over a store in memory.

export type ShelfStore = Pick<
  Store,
  | 'followersAudience'
  | 'members'
  | 'pinContact'
  | 'addMember'
  | 'removeMember'
  | 'readAudience'
  | 'writeItem'
>

/**
 * Brings the followers audience in line with the accepted followers, and
 * the shelf in it with the books. Nothing is created while nobody follows.
 * `incomplete` when a follower could not be added for now (offline, say):
 * the shelf is still written, and a later sync adds them.
 */
export async function syncShelfWith(
  store: ShelfStore,
  hasAudience: boolean,
  /** Undefined while the library is not encrypted: the shelf is left alone. */
  books: (() => Promise<BookView[]>) | undefined,
  api: {
    listPeople: () => Promise<Person[]>
    fetchKey: (id: string) => Promise<WirePublicKey>
  },
  /**
   * The sleep records to show (`sleepShareOf`), or null when the owner
   * keeps them private: a shared copy is then taken away. Left alone when
   * not given.
   */
  sleep?: () => Promise<string | null>,
  /** The added account the shelf is for; the main account's when left out. */
  persona?: string,
) {
  // Read first: with nothing to share and no audience yet, none is made.
  const shared = sleep ? await sleep() : undefined
  if (!books && shared == null && !hasAudience) return { incomplete: false }
  const people = await api.listPeople()
  const followers = people.filter((p) => p.follower === 'accepted')
  if (!followers.length && !hasAudience) return { incomplete: false }
  let incomplete = false
  const audienceId = await store.followersAudience()
  const members = await store.members(audienceId)
  const done = new Set(
    members.filter((m) => m.listed && m.granted).map((m) => m.id),
  )
  for (const person of followers) {
    // Listed and holding the key: nothing to do. Otherwise (new, or a
    // grant lost or taken back) add them again, which is idempotent.
    if (done.has(person.id)) continue
    try {
      await store.pinContact(
        person.id,
        person.name,
        await api.fetchKey(person.id),
      )
      await store.addMember(audienceId, person.id)
    } catch (cause) {
      // Their keys changed: trying again cannot help, and the people page
      // says so. Anything else (offline, they left meanwhile) may pass.
      if (!(cause instanceof Error && /keys changed/.test(cause.message)))
        incomplete = true
    }
  }
  const wanted = new Set(followers.map((p) => p.id))
  for (const member of members)
    if (member.listed && !wanted.has(member.id))
      await store.removeMember(audienceId, member.id)
  const text = books && shelfOf(await books(), persona)
  const { items } = await store.readAudience(audienceId)
  const current = liveItem(items, SHELF)
  if (text !== undefined && current?.json !== text)
    await store.writeItem({
      audienceId,
      kind: SHELF,
      id: current?.id,
      json: text,
      expectedVersion: current?.version ?? 0n,
    })
  if (shared !== undefined) {
    const now = liveItem(items, SLEEP)
    // Made private: the shared copy is deleted (its tombstone written).
    if (shared === null) {
      if (now)
        await store.writeItem({
          audienceId,
          kind: SLEEP,
          id: now.id,
          expectedVersion: now.version,
        })
    } else if (now?.json !== shared)
      await store.writeItem({
        audienceId,
        kind: SLEEP,
        id: now?.id,
        json: shared,
        expectedVersion: now?.version ?? 0n,
      })
  }
  return { incomplete }
}
