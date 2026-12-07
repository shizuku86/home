import { createContext, useContext, useEffect, useMemo } from 'react'

import { authClient } from './auth-client'
import { createLibraryCache } from './library-cache'
import type { ListedBook } from './library-cache'
import { booksFetch, libraryRoute } from './library-route'
import { useSessionSettled } from './session-check'
import { clearStored } from './stored'

const LibraryCacheContext = createContext<ReturnType<
  typeof createLibraryCache<ListedBook[]>
> | null>(null)

/**
 * The library's list, read once and shared by the pages. It is never kept
 * in the browser's storage (docs/e2ee-design.md 7.5): it is read again on
 * each visit, once the library is open.
 */
export function LibraryCacheProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const sessionId = session.data?.session.id
  // Signed out (not merely offline): nothing of the library stays here.
  // Only once the check has really run: clearing before it starts threw
  // away notes still waiting to be saved.
  const settled = useSessionSettled(session)
  useEffect(() => {
    if (settled && !session.data && !session.error) clearStored()
  }, [settled, session.data, session.error])
  const status = libraryRoute.useStatus()
  const cache = useMemo(
    () =>
      createLibraryCache<ListedBook[]>(async () => {
        if (!userId || !sessionId) throw new Error('Unauthorized')
        const response = await booksFetch('')
        if (!response.ok) throw new Error('Failed to load books')
        return response.json() as Promise<ListedBook[]>
      }),
    // Read again for another user, and once the library opens.
    [userId, sessionId, status === 'open'],
  )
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
