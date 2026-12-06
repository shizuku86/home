import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { CatalogRecord } from '../../../shared/book-catalog'
import { apiOrigin, authClient } from './auth-client'
import { useKeyring } from './keyring'
import { syncFollowers } from './follows'
import { listPersonas, personaStore, putPublicShelf } from './personas'
import { writePublicShelves } from './public-shelf'
import { changeAccountSleep } from './shown-to'
import { shelfOf } from './shelf'
import type { ShelfBook } from './shelf'
import { createSealedBooks } from './sealed-books'
import { onSharedChange } from './shared-change'
import { sleepShareOf, SHARED_SLEEPS } from './shared-sleep'
import { loadSleepSettings, sleepRequest } from './sleep'
import type { SleepRecord } from './sleep'
import type {
  BookView,
  LibraryStore,
  SealedBooks,
  Visibility,
} from './sealed-books'

// Where the library is (docs/e2ee-design.md stage 4): the plaintext books
// API until the user moves it, then the encrypted store, opened with the
// user's keys. Pages send their requests through `booksFetch`, which
// answers from whichever holds the library.

/** What this user's vault keeps for the library. */
interface LibraryVault {
  library?: { audienceId: string; sealedAt: string }
  /** Who sees a newly added book (4.9); private when unset. */
  libraryDefaults?: { visibility: Visibility }
  /** Whether followers see the sleep records; private when unset. */
  sleepSharing?: { visibility: Visibility }
}

export type LibraryMode =
  /** Not known yet: the pages show the plaintext library meanwhile. */
  | 'checking'
  /** Encrypted, and the store is being opened with the open keys. */
  | 'opening'
  /** On the server in plaintext (not moved yet). */
  | 'plain'
  /** Encrypted, and the keys are closed: unlock to see it. */
  | 'sealed-locked'
  /** Encrypted and open in this tab. */
  | 'sealed'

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
  mode: LibraryMode
  /**
   * Records that the library moved (after the move checked out), only if
   * the plaintext books are still at `revision` and `user` is signed in.
   */
  markSealed: (move: {
    audienceId: string
    revision: number
    user: string
  }) => Promise<void>
  /** Builds the library the move writes to, before it is in use. */
  open: (audienceId: string) => SealedBooks | undefined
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

/** The encrypted library open in this tab; read by `booksFetch`. */
let active: SealedBooks | undefined
/** Called after `booksFetch` changed the encrypted library. */
let changed: (() => void) | undefined

export interface SealedState {
  sealed: boolean
  audienceId: string | null
  /** The plaintext library's revision, for the move. */
  revision: number
}

export async function serverSealed() {
  const response = await fetch(`${apiOrigin}/api/v1/books/sealed`, {
    credentials: 'include',
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Failed to read the library state')
  return (await response.json()) as SealedState
}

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
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const keyring = useKeyring()
  const [sealedOnServer, setSealedOnServer] = useState<{
    user: string
    sealed: boolean
    audienceId: string | null
  }>()
  const vault = keyring.vault as
    (LibraryVault & { privateAudience?: string }) | undefined
  const known = sealedOnServer?.user === userId ? sealedOnServer : undefined
  // The vault says where the books are. Should the move have stopped after
  // the server recorded it but before the vault did, the server's record is
  // taken only if it names this user's own private audience.
  const audienceId =
    vault?.library?.audienceId ??
    (known?.audienceId && known.audienceId === vault?.privateAudience
      ? known.audienceId
      : undefined)
  const store = keyring.store as LibraryStore | undefined

  useEffect(() => {
    if (!userId) return
    let current = true
    serverSealed()
      .then(({ sealed, audienceId: recorded }) => {
        if (current)
          setSealedOnServer({ user: userId, sealed, audienceId: recorded })
      })
      // Unknown (offline, an older API): the plaintext API decides, and
      // answers 410 once the library has moved.
      .catch(() => {
        if (current)
          setSealedOnServer({ user: userId, sealed: false, audienceId: null })
      })
    return () => {
      current = false
    }
  }, [userId])

  const defaultVisibility = vault?.libraryDefaults?.visibility ?? 'private'
  // Read when a book is added, so the library need not be built again.
  const defaultRef = useRef(defaultVisibility)
  defaultRef.current = defaultVisibility
  const open = useCallback(
    (id: string) =>
      store
        ? createSealedBooks({
            store,
            audienceId: id,
            catalog,
            defaultVisibility: () => defaultRef.current,
          })
        : undefined,
    [store],
  )
  const engine = useMemo(
    () => (audienceId ? open(audienceId) : undefined),
    [audienceId, open],
  )
  // Set while rendering, so the pages below already send to it.
  active = engine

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
  // `user` owns the store being written: the records are read as theirs
  // only, so a sign-in changed meanwhile cannot send another's records.
  const sharedSleep = useCallback(async (user: string) => {
    if (sleepRef.current !== 'public') return null
    return sleepShare(user)
  }, [])
  /** The sleep records as followers see them, read as `user`'s only. */
  const sleepShare = useCallback(async (user: string) => {
    const init = { headers: { 'X-Expected-User': user } }
    const [records, settings] = await Promise.all([
      sleepRequest<SleepRecord[]>(`?limit=${SHARED_SLEEPS}`, init),
      loadSleepSettings(init),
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
            () => sharedSleep(storeUser),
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
                sleep ? () => sleepShare(storeUser) : async () => null,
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
    changed = later
    const stopListening = onSharedChange(later)
    // At once on opening: a shelf written by an older version may hold
    // books that are private now.
    run()
    return () => {
      clearTimeout(timer)
      retryLater.current = undefined
      stopListening()
      if (changed === later) changed = undefined
    }
  }, [engine, fullStore, syncShelf])

  const markSealed = useCallback(
    async (move: { audienceId: string; revision: number; user: string }) => {
      // The server first, and only over the books the move read; then the
      // vault (if that fails, the server's record still opens the books).
      const response = await fetch(`${apiOrigin}/api/v1/books/sealed`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Expected-User': move.user,
        },
        body: JSON.stringify({
          expectedRevision: move.revision,
          audienceId: move.audienceId,
        }),
      })
      if (response.status === 409)
        throw new Error(
          '移しているあいだに蔵書が変わりました。もう一度「控えを保存して移す」を押してください（送り済みの本は送り直しません）。',
        )
      if (!response.ok) throw new Error('移行を記録できませんでした。')
      setSealedOnServer({
        user: move.user,
        sealed: true,
        audienceId: move.audienceId,
      })
      await keyring.updateVault((current) => {
        const v = current as typeof current & LibraryVault
        if (v.library?.audienceId === move.audienceId) return undefined
        v.library = {
          audienceId: move.audienceId,
          sealedAt: new Date().toISOString(),
        }
        return v
      })
    },
    [keyring],
  )

  // Signed out, or the sign-in not checked yet: the pages handle that
  // themselves, as they did before the library could be encrypted.
  const mode: LibraryMode = !userId
    ? 'plain'
    : engine
      ? 'sealed'
      : audienceId
        ? 'opening'
        : known?.sealed
          ? 'sealed-locked'
          : known
            ? 'plain'
            : 'checking'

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
      mode,
      markSealed,
      open,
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
      mode,
      markSealed,
      open,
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

/**
 * A request to the books API (`path` below `/api/v1/books`): answered by
 * the encrypted library when it is open, else sent to the server.
 */
export async function booksFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const library = active
  if (!library)
    return fetch(`${apiOrigin}/api/v1/books${path}`, {
      credentials: 'include',
      ...init,
    })
  const method = init.method ?? 'GET'
  const result = await library.request(
    method,
    path,
    typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
  )
  if (method !== 'GET' && result.status < 300) changed?.()
  return new Response(
    result.json === undefined ? null : JSON.stringify(result.json),
    {
      status: result.status,
      headers: { 'Content-Type': 'application/json' },
    },
  )
}

/** Whether the books come from the encrypted library in this tab. */
export function libraryIsSealed() {
  return active !== undefined
}
