import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import type { CatalogRecord } from '../../../shared/book-catalog'
import { apiOrigin, authClient } from './auth-client'
import { useKeyring } from './keyring'
import { createSealedBooks } from './sealed-books'
import type { LibraryStore, SealedBooks } from './sealed-books'

// Where the library is (docs/e2ee-design.md stage 4): the plaintext books
// API until the user moves it, then the encrypted store, opened with the
// user's keys. Pages send their requests through `booksFetch`, which
// answers from whichever holds the library.

/** What this user's vault keeps for the library. */
interface LibraryVault {
  library?: { audienceId: string; sealedAt: string }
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

interface SealedLibrary {
  mode: LibraryMode
  /** Records that the library moved (after the move checked out). */
  markSealed: (audienceId: string) => Promise<void>
  /** Builds the library the move writes to, before it is in use. */
  open: (audienceId: string) => SealedBooks | undefined
}

const SealedLibraryContext = createContext<SealedLibrary | null>(null)

/** The encrypted library open in this tab; read by `booksFetch`. */
let active: SealedBooks | undefined

async function serverSealed() {
  const response = await fetch(`${apiOrigin}/api/v1/books/sealed`, {
    credentials: 'include',
  })
  if (!response.ok) throw new Error('Failed to read the library state')
  return ((await response.json()) as { sealed: boolean }).sealed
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
  }>()
  const audienceId = (keyring.vault as LibraryVault | undefined)?.library
    ?.audienceId
  const store = keyring.store as LibraryStore | undefined

  useEffect(() => {
    if (!userId) return
    let current = true
    serverSealed()
      .then((sealed) => {
        if (current) setSealedOnServer({ user: userId, sealed })
      })
      // Unknown (offline, an older API): the plaintext API decides, and
      // answers 410 once the library has moved.
      .catch(() => {
        if (current) setSealedOnServer({ user: userId, sealed: false })
      })
    return () => {
      current = false
    }
  }, [userId])

  const open = useCallback(
    (id: string) =>
      store ? createSealedBooks({ store, audienceId: id, catalog }) : undefined,
    [store],
  )
  const engine = useMemo(
    () => (audienceId ? open(audienceId) : undefined),
    [audienceId, open],
  )
  // Set while rendering, so the pages below already send to it.
  active = engine

  const known = sealedOnServer?.user === userId ? sealedOnServer : undefined
  // The vault says moved but the server was not told (the move stopped
  // between the two): tell it now, so old pages stop writing plaintext.
  useEffect(() => {
    if (!audienceId || !known || known.sealed) return
    void fetch(`${apiOrigin}/api/v1/books/sealed`, {
      method: 'POST',
      credentials: 'include',
    }).then((response) => {
      if (response.ok && userId)
        setSealedOnServer({ user: userId, sealed: true })
    })
  }, [audienceId, known, userId])

  const markSealed = useCallback(
    async (id: string) => {
      await keyring.updateVault((vault) => {
        const v = vault as typeof vault & LibraryVault
        if (v.library?.audienceId === id) return undefined
        v.library = { audienceId: id, sealedAt: new Date().toISOString() }
        return v
      })
      const response = await fetch(`${apiOrigin}/api/v1/books/sealed`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!response.ok) throw new Error('Failed to record the move')
      if (userId) setSealedOnServer({ user: userId, sealed: true })
    },
    [keyring, userId],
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

  const value = useMemo(
    () => ({ mode, markSealed, open }),
    [mode, markSealed, open],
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
  const result = await library.request(
    init.method ?? 'GET',
    path,
    typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
  )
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
