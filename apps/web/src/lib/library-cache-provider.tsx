import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { apiOrigin, authClient } from './auth-client'
import { createLibraryCache } from './library-cache'
import { useSessionSettled } from './session-check'
import { clearStored, readStored, writeStored } from './stored'
import type { Book } from './library-cache'

const LibraryCacheContext = createContext<ReturnType<
  typeof createLibraryCache<Book[]>
> | null>(null)

export function LibraryCacheProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const sessionId = session.data?.session.id
  // Storage is read only after the first render, which must match the
  // server's; until the sign-in is checked, the last user's list shows.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  // Until the sign-in check has really run, the last user still holds.
  const settled = useSessionSettled(session)
  const lastUser = useMemo(
    () =>
      mounted && !settled
        ? readStored<string>('local', 'last-user')
        : undefined,
    [mounted, settled],
  )
  useEffect(() => {
    if (userId) writeStored('local', 'last-user', userId)
  }, [userId])
  // Signed out (not merely offline): nothing of the library stays here.
  // Only once the check has really run: clearing before it starts threw
  // away notes still waiting to be saved.
  useEffect(() => {
    if (settled && !session.data && !session.error) clearStored()
  }, [settled, session.data, session.error])
  const owner = userId ?? lastUser
  const cache = useMemo(() => {
    // The list from the last visit shows at once on coming back; the
    // fresh one replaces it when it arrives.
    const key = mounted && owner ? `books:${owner}` : undefined
    return createLibraryCache<Book[]>(
      async () => {
        if (!userId || !sessionId) throw new Error('Unauthorized')
        const response = await fetch(`${apiOrigin}/api/v1/books`, {
          credentials: 'include',
        })
        if (!response.ok) throw new Error('Failed to load books')
        return response.json() as Promise<Book[]>
      },
      {
        initial: key ? readStored<Book[]>('local', key) : undefined,
        onLoaded: (books) => {
          if (key) writeStored('local', key, books)
        },
      },
    )
  }, [mounted, owner, userId, sessionId])
  return (
    <LibraryCacheContext.Provider value={cache}>
      {children}
    </LibraryCacheContext.Provider>
  )
}

export function useLibraryCache() {
  const cache = useContext(LibraryCacheContext)
  if (!cache) throw new Error('LibraryCacheProvider is required')
  return cache
}
