import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react'
import type { Store } from '@shizuku86/e2ee'
import type { CatalogRecord } from '../../../shared/book-catalog'
import { apiOrigin } from './auth-client'
import { useKeyring } from '#/lib/keys/keyring-context'
import { syncFollowers } from './follows'
import { listPersonas, personaStore, putPublicShelf } from './personas'
import { writePublicShelves } from './public-shelf'
import { changeAccountSleep } from './shown-to'
import { shelfOf } from './shelf'
import type { ShelfBook } from './shelf'
import { createSealedBooks } from './sealed-books'
import { libraryRoute, onLibraryChange } from './library-route'
import { useSealedSpace } from './sealed-space/use-sealed-space'
import { onSharedChange } from './shared-change'
import { sleepShareOf, SHARED_SLEEPS } from './shared-sleep'
import { sleepRequest } from './sleep/sleep-route'
import { loadSleepSettings } from './sleep/sleep-settings'
import type { SleepRecord } from './sleep/sleep-types'
import type { BookView } from './books/book-view'
import type { Visibility } from './books/stored-book'

// The library, kept encrypted (docs/e2ee-design.md stage 4) and opened
// with the user's keys, and what is shared of it: the followers' shelves,
// the added accounts' and the public copies (4.9, A2-4, A3).

/** What this user's vault keeps for the library. */
interface LibraryVault {
  /** Who sees a newly added book (4.9); private when unset. */
  libraryDefaults?: { visibility: Visibility }
  /** Whether followers see the sleep records; private when unset. */
  sleepSharing?: { visibility: Visibility }
}

export interface SyncOptions {
  /** The books as a change about to be saved leaves them. */
  books?: (books: BookView[]) => BookView[]
  /** Whether added accounts share the sleep records, as about to be saved. */
  sleep?: Record<string, boolean>
  /**
   * The added account whose shelf must be written: its failure is thrown,
   * not left for a later try (a book is taken off it before being saved).
   */
  required?: string
}

/**
 * Syncs each added account's followers and shelf. A failure is tried again
 * later (`incomplete`), and an account the server no longer has (403) is
 * skipped, except for `required`, whose failure is thrown.
 */
export async function syncAddedAccounts({
  personas,
  sync,
  required,
}: {
  personas: { id: string; hasAudience: boolean; sleep?: boolean }[]
  sync: (
    persona: string,
    hasAudience: boolean,
    sleep: boolean,
  ) => Promise<{ incomplete: boolean }>
  required?: string
}) {
  let incomplete = false
  for (const { id, hasAudience, sleep } of personas) {
    try {
      const result = await sync(id, hasAudience, sleep ?? false)
      incomplete ||= result.incomplete
    } catch (cause) {
      if (id === required) throw cause
      if ((cause as { status?: number }).status !== 403) incomplete = true
    }
  }
  if (required && !personas.some((p) => p.id === required))
    throw new Error('the account is not in the vault')
  return { incomplete }
}

interface SealedLibrary {
  /**
   * Brings the followers and the shelf they see up to date now (4.9).
   * `books` writes the shelves as a change about to be saved would leave
   * them, so a book is off a shelf before it is saved as hidden.
   * Runs by itself when the library opens and after it changes.
   */
  syncShelf: (options?: SyncOptions) => Promise<void>
  /** Who sees a newly added book. */
  defaultVisibility: Visibility
  setDefaultVisibility: (visibility: Visibility) => Promise<void>
  /** The shelf followers see now; undefined while the library is closed. */
  ownShelf: () => Promise<ShelfBook[] | undefined>
  /** Whether followers see the sleep records. */
  sleepVisibility: Visibility
  /**
   * Saves who sees the sleep records and brings the followers' copy in
   * line; made private, it resolves only once the copy is gone.
   */
  setSleepVisibility: (visibility: Visibility) => Promise<void>
  /** Whether an added account's followers see the sleep records. */
  setAccountSleep: (persona: string, shared: boolean) => Promise<void>
  /** Whether the shared things can be changed now (the keys open). */
  canShare: boolean
}

const SealedLibraryContext = createContext<SealedLibrary | null>(null)

async function catalog(isbn13: string) {
  const response = await fetch(
    `${apiOrigin}/api/v1/books/catalog?${new URLSearchParams({ isbn: isbn13 })}`,
    { credentials: 'include' },
  )
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Failed to look up the book')
  return (await response.json()) as CatalogRecord
}

export function SealedLibraryProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const keyring = useKeyring()
  const vault = keyring.vault as LibraryVault | undefined

  const defaultVisibility = vault?.libraryDefaults?.visibility ?? 'private'
  // Read when a book is added, so the library need not be built again.
  const defaultRef = useRef(defaultVisibility)
  defaultRef.current = defaultVisibility
  const build = useCallback(
    (store: Store, audienceId: string) =>
      createSealedBooks({
        store: store,
        audienceId,
        catalog,
        defaultVisibility: () => defaultRef.current,
      }),
    [],
  )
  const engine = useSealedSpace({
    space: 'library',
    route: libraryRoute,
    // The books are this user's private audience (it existed before).
    make: (store) => store.privateAudience(),
    build,
  })

  // The shelf followers see (4.9): synced when the library opens, and a
  // moment after it changes (one write for a burst of edits).
  const fullStore = keyring.store
  const hasFollowersAudience = Boolean(
    (keyring.vault as { followersAudience?: string } | undefined)
      ?.followersAudience,
  )
  const sleepVisibility = vault?.sleepSharing?.visibility ?? 'private'
  // Read by the sync when it runs, so a change is sent at once.
  const sleepRef = useRef(sleepVisibility)
  sleepRef.current = sleepVisibility
  const sharedSleep = useCallback(async () => {
    if (sleepRef.current !== 'public') return null
    return sleepShare()
  }, [])
  /** The sleep records as followers see them (this user's own store). */
  const sleepShare = useCallback(async () => {
    const [records, settings] = await Promise.all([
      sleepRequest<SleepRecord[]>(`?limit=${SHARED_SLEEPS}`),
      loadSleepSettings(),
    ])
    return sleepShareOf(records, settings.dayStartHour)
  }, [])
  const syncing = useRef<Promise<unknown>>(undefined)
  // Set by the effect below: try the sync again a while later.
  const retryLater = useRef<() => void>(undefined)
  const storeUser = keyring.authUserId
  const { readVault, updateVault } = keyring
  const syncShelf = useCallback(
    async (options: SyncOptions = {}) => {
      // The sleep records are shared even before the library is encrypted.
      if (!fullStore || !storeUser) return
      // One at a time; a sync asked for meanwhile runs after it.
      const previous = syncing.current ?? Promise.resolve()
      const next = previous
        .catch(() => undefined)
        .then(async () => {
          const books =
            engine &&
            (async () => {
              const all = await engine.all()
              return options.books ? options.books(all) : all
            })
          const main = await syncFollowers(
            fullStore,
            hasFollowersAudience,
            books,
            () => sharedSleep(),
          )
          // Then each added account's followers and shelf (A2-4).
          const added = await syncAddedAccounts({
            personas: Object.entries(
              (readVault()?.personas ?? {}) as Record<
                string,
                { followersAudience?: string; sleepShared?: boolean }
              >,
            ).map(([id, entry]) => ({
              id,
              hasAudience: Boolean(entry.followersAudience),
              sleep: options.sleep?.[id] ?? entry.sleepShared === true,
            })),
            sync: async (persona, hasAudience, sleep) =>
              syncFollowers(
                await personaStore(
                  { authUserId: storeUser, readVault, updateVault },
                  persona,
                ),
                hasAudience,
                books,
                // Shared only when chosen for this account (A2-4c).
                sleep ? () => sleepShare() : async () => null,
                persona,
              ),
            required: options.required,
          })
          // Then each public account's copy, in plain text (A3). A sync that
          // narrows who sees a book must write them all before it is saved.
          const strict =
            options.books !== undefined || options.required !== undefined
          let published = { incomplete: false }
          if (engine) {
            const personas = await listPersonas(storeUser).catch(
              (cause: unknown) => {
                if (strict) throw cause
                return undefined
              },
            )
            published = personas
              ? await writePublicShelves({
                  user: storeUser,
                  personas,
                  read: async (fresh) => {
                    const read = await engine.snapshot(fresh)
                    return {
                      books: options.books
                        ? options.books(read.books)
                        : read.books,
                      readAt: read.readAt,
                    }
                  },
                  write: (persona, shelf, readAt) =>
                    putPublicShelf(storeUser, persona, shelf, readAt),
                  strict,
                })
              : { incomplete: true }
          }
          const incomplete =
            main.incomplete || added.incomplete || published.incomplete
          return { incomplete }
        })
      syncing.current = next
      // Whoever asked, a sync that failed or left a follower out is tried
      // again (the shelf itself may well be written: see `incomplete`).
      try {
        const { incomplete } = await next
        if (incomplete) retryLater.current?.()
      } catch (cause) {
        retryLater.current?.()
        throw cause
      }
    },
    [
      engine,
      fullStore,
      storeUser,
      hasFollowersAudience,
      sharedSleep,
      sleepShare,
      readVault,
      updateVault,
    ],
  )
  useEffect(() => {
    if (!fullStore) return
    let timer: ReturnType<typeof setTimeout> | undefined
    // A sync that failed (offline, say) is tried again a while later, so a
    // book made private does not stay on the shelf.
    const run = () => {
      clearTimeout(timer)
      syncShelf().catch(() => undefined)
    }
    retryLater.current = () => {
      clearTimeout(timer)
      timer = setTimeout(run, 30_000)
    }
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(run, 3000)
    }
    const stopChanges = onLibraryChange(later)
    const stopListening = onSharedChange(later)
    // At once on opening: a shelf written by an older version may hold
    // books that are private now.
    run()
    return () => {
      clearTimeout(timer)
      retryLater.current = undefined
      stopListening()
      stopChanges()
    }
  }, [engine, fullStore, syncShelf])

  const setDefaultVisibility = useCallback(
    async (visibility: Visibility) => {
      await keyring.updateVault((current) => {
        const v = current as typeof current & LibraryVault
        if ((v.libraryDefaults?.visibility ?? 'private') === visibility)
          return undefined
        v.libraryDefaults = { visibility }
        return v
      })
    },
    [keyring],
  )
  const setSleepVisibility = useCallback(
    async (visibility: Visibility) => {
      await keyring.updateVault((current) => {
        const v = current as typeof current & LibraryVault
        if ((v.sleepSharing?.visibility ?? 'private') === visibility)
          return undefined
        v.sleepSharing = { visibility }
        return v
      })
      sleepRef.current = visibility
      // Made private: not done until followers can no longer read them.
      if (visibility === 'private') await syncShelf()
      else syncShelf().catch(() => undefined)
    },
    [keyring, syncShelf],
  )
  /**
   * Whether an added account's followers see the sleep records (A2-4c).
   * Taken away: the account's shelf is written without them first, and the
   * choice saved only then.
   */
  const setAccountSleep = useCallback(
    (persona: string, shared: boolean) =>
      changeAccountSleep({
        persona,
        shared,
        sync: syncShelf,
        save: (value) =>
          keyring.updateVault((current) => {
            const personas = current.personas as
              Record<string, { sleepShared?: boolean }> | undefined
            const entry = personas?.[persona]
            if (!entry || (entry.sleepShared === true) === value)
              return undefined
            return {
              ...current,
              personas: {
                ...personas,
                [persona]: { ...entry, sleepShared: value },
              },
            }
          }),
      }),
    [keyring, syncShelf],
  )
  const ownShelf = useCallback(async () => {
    if (!engine) return undefined
    return (JSON.parse(shelfOf(await engine.all())) as { books: ShelfBook[] })
      .books
  }, [engine])

  const value = useMemo(
    () => ({
      syncShelf,
      defaultVisibility,
      setDefaultVisibility,
      ownShelf,
      sleepVisibility,
      setSleepVisibility,
      setAccountSleep,
      canShare: Boolean(fullStore),
    }),
    [
      sleepVisibility,
      setSleepVisibility,
      setAccountSleep,
      engine,
      fullStore,
      syncShelf,
      defaultVisibility,
      setDefaultVisibility,
      ownShelf,
    ],
  )
  return (
    <SealedLibraryContext.Provider value={value}>
      {children}
    </SealedLibraryContext.Provider>
  )
}

export function useSealedLibrary() {
  const library = useContext(SealedLibraryContext)
  if (!library) throw new Error('SealedLibraryProvider is required')
  return library
}
