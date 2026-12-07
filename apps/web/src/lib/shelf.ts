import type { Store, WirePublicKey } from '@shizuku86/e2ee'
import { bookGenres } from '../../../shared/book-classification'
import type { ListedBook } from './library-cache'
import { magazineOf } from './books/magazine'
import type { BookView } from './books/book-view'
import type { StoredMagazine } from './books/magazine'
import { parseSleepShare } from './shared-sleep'
import type { SharedSleep } from './shared-sleep'

// The shelf (docs/e2ee-design.md 4.9): what accepted followers see of the
// books, kept as one encrypted item in the followers audience. No network
// here, so the rules can be tested over a store in memory.

export type Relation = 'none' | 'asked' | 'accepted'

export interface Person {
  id: string
  name: string
  /** Their self-introduction; empty if none. */
  bio?: string
  iconUrl?: string | null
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

/**
 * One book as followers see it: the book's own details and the owner's
 * status and score, nothing else (no notes, prices, places or copies).
 * The fields after `rating` came later: older shelves lack them.
 */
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
  isbn13?: string | null
  label?: string | null
  labelNumber?: string | null
  genres?: string[]
  language?: string
  publishedDate?: string | null
  /** The day it was added (`2026-12-03`), for 登録が新しい順. */
  addedOn?: string
  /** A magazine issue (雑誌): its 雑誌コード and 号, not its barcode. */
  magazine?: ShelfMagazine
}

export type ShelfMagazine = Omit<StoredMagazine, 'jan'>

/** A shelf's magazine issue, checked; undefined if it is not one. */
export function shelfMagazineOf(value: unknown): ShelfMagazine | undefined {
  const magazine = magazineOf(
    typeof value === 'object' && value !== null
      ? { ...value, jan: null }
      : value,
  )
  if (!magazine) return undefined
  const { jan: _jan, ...shared } = magazine
  return shared
}

interface Shelf {
  shelf: 1
  books: ShelfBook[]
}

/**
 * Which books a shelf shows: the main account's, those made public (4.9;
 * a book without the field is private); an added account's, those shown
 * to it (docs/accounts-design.md A2).
 */
export function shownOn(persona?: string) {
  return (book: BookView) =>
    persona ? book.shownTo.includes(persona) : book.visibility === 'public'
}

export function shelfOf(books: BookView[], persona?: string): string {
  const shelf: Shelf = {
    shelf: 1,
    books: books
      .filter(shownOn(persona))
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
        isbn13: book.isbn13,
        label: book.label,
        labelNumber: book.labelNumber,
        genres: book.genres,
        language: book.language,
        publishedDate: book.publishedDate,
        addedOn: book.createdAt.slice(0, 10),
        ...(book.magazine ? { magazine: shelfMagazineOf(book.magazine) } : {}),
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

/** The kinds of the items in the followers audience (ItemKind codes). */
const SHELF = 1
const SLEEP = 6

/** The live item of `kind`: at most one of each in the followers audience. */
function liveItem<T extends { kind: number; state: number }>(
  items: T[],
  kind: number,
) {
  return items.find((item) => item.state === 1 && item.kind === kind)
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

type ShelfReader = Pick<Store, 'readAudience' | 'listAudiences'>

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

/**
 * `ownerId`'s sleep records, if they accepted this user and made them
 * public; undefined otherwise.
 */
export async function readSleep(
  store: ShelfReader,
  ownerId: string,
): Promise<SharedSleep | undefined> {
  const audience = (await store.listAudiences()).find(
    (a) => !a.owned && a.ownerId === ownerId,
  )
  if (!audience) return undefined
  const content = await store.readAudience(audience.id, audience)
  const item = liveItem(content.items, SLEEP)
  return item && parseSleepShare(item.json)
}

/** `ownerId`'s shelf, if they accepted this user; undefined otherwise. */
export async function readShelf(store: ShelfReader, ownerId: string) {
  return (await readShelves(store, [ownerId])).get(ownerId)
}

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

const genreSet = new Set<string>(bookGenres)
const languages = new Set(['ja', 'ko', 'en', 'other'])

/**
 * A shelf as books for the library's list (search, filters, sorts). Built
 * from the shelf alone, so nothing the owner kept private can be in it.
 */
/** A shelf's issue as a book of the list: no barcode is ever shared. */
function withMagazine(value: unknown): Pick<ListedBook, 'magazine'> {
  const magazine = shelfMagazineOf(value)
  return magazine ? { magazine: { ...magazine, jan: null } } : {}
}

export function shelfBooks(shelf: ShelfBook[]): ListedBook[] {
  const text = (value: unknown) =>
    typeof value === 'string' && value ? value : null
  return shelf.map((book, index) => ({
    id: `shelf-${index}`,
    isbn13: text(book.isbn13),
    title: String(book.title),
    publisher: text(book.publisher),
    coverImageUrl: text(book.coverImageUrl),
    amazonUrl: null,
    amazonProductUrl: null,
    seriesName: text(book.seriesName),
    volumeNumber: text(book.volumeNumber),
    label: text(book.label),
    labelNumber: text(book.labelNumber),
    language: (languages.has(String(book.language))
      ? book.language
      : 'ja') as ListedBook['language'],
    tags: Array.isArray(book.tags) ? book.tags.map(String) : [],
    edition: null,
    authors: Array.isArray(book.authors)
      ? book.authors.map((name) => ({ name: String(name) }))
      : [],
    copies: [],
    readingStatus: book.readingStatus as ListedBook['readingStatus'],
    genres: (Array.isArray(book.genres) ? book.genres : []).filter((g) =>
      genreSet.has(g),
    ) as ListedBook['genres'],
    rating: typeof book.rating === 'number' ? book.rating : null,
    publishedDate: text(book.publishedDate),
    createdAt: text(book.addedOn) ?? undefined,
    ...withMagazine(book.magazine),
  }))
}
