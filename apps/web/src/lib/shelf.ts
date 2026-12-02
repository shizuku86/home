import type { Store, WirePublicKey } from '@shizuku86/e2ee'
import type { BookView } from './sealed-books'

// The shelf (docs/e2ee-design.md 4.9): what accepted followers see of the
// books, kept as one encrypted item in the followers audience. No network
// here, so the rules can be tested over a store in memory.

export type Relation = 'none' | 'asked' | 'accepted'

export interface Person {
  id: string
  name: string
  /** Whether I follow them. */
  following: Relation
  /** Whether they follow me. */
  follower: Relation
}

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

/** One book as followers see it. */
export interface ShelfBook {
  title: string
  subtitle: string | null
  authors: string[]
  seriesName: string | null
  volumeNumber: string | null
  publisher: string | null
  coverImageUrl: string | null
  tags: string[]
  readingStatus: string
  rating: number | null
}

interface Shelf {
  shelf: 1
  books: ShelfBook[]
}

export function shelfOf(books: BookView[]): string {
  const shelf: Shelf = {
    shelf: 1,
    // Only the books made public (4.9): a book without the field is private.
    books: books
      .filter((book) => book.visibility === 'public')
      .map((book) => ({
        title: book.title,
        subtitle: book.subtitle,
        authors: book.authors.map((a) => a.name),
        seriesName: book.seriesName,
        volumeNumber: book.volumeNumber,
        publisher: book.publisher,
        coverImageUrl: book.coverImageUrl,
        tags: book.tags,
        readingStatus: book.readingStatus,
        rating: book.rating,
      }))
      .sort(
        (a, b) =>
          (a.seriesName ?? a.title).localeCompare(b.seriesName ?? b.title) ||
          (a.volumeNumber ?? '').localeCompare(b.volumeNumber ?? '', 'ja', {
            numeric: true,
          }) ||
          a.title.localeCompare(b.title),
      ),
  }
  return JSON.stringify(shelf)
}

/** The shelf item: the one live item of the followers audience. */
async function shelfItem(
  store: Pick<Store, 'readAudience'>,
  audienceId: string,
) {
  const content = await store.readAudience(audienceId)
  return content.items.find((item) => item.state === 1)
}

/**
 * Brings the followers audience in line with the accepted followers, and
 * the shelf in it with the books. Nothing is created while nobody follows.
 * `incomplete` when a follower could not be added for now (offline, say):
 * the shelf is still written, and a later sync adds them.
 */
export async function syncShelfWith(
  store: ShelfStore,
  hasAudience: boolean,
  books: () => Promise<BookView[]>,
  api: {
    listPeople: () => Promise<Person[]>
    fetchKey: (id: string) => Promise<WirePublicKey>
  },
) {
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
  const text = shelfOf(await books())
  const current = await shelfItem(store, audienceId)
  if (current?.json !== text)
    await store.writeItem({
      audienceId,
      kind: 1,
      id: current?.id,
      json: text,
      expectedVersion: current?.version ?? 0n,
    })
  return { incomplete }
}

/** `ownerId`'s shelf, if they accepted this user; undefined otherwise. */
export async function readShelf(
  store: Pick<Store, 'readAudience' | 'listAudiences'>,
  ownerId: string,
) {
  const audiences = await store.listAudiences()
  for (const audience of audiences) {
    if (audience.ownerId !== ownerId || audience.owned) continue
    const item = await shelfItem(store, audience.id)
    if (!item) continue
    const parsed = JSON.parse(item.json) as Partial<Shelf>
    if (parsed.shelf === 1 && Array.isArray(parsed.books)) return parsed.books
  }
  return undefined
}
