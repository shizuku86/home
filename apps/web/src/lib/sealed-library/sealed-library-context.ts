import { createContext, useContext } from 'react'
import type { ShelfBook } from '../shelf/shelf-book'
import type { Visibility } from '../books/stored-book'
import type { SyncOptions } from './library-vault'

export interface SealedLibrary {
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

export const SealedLibraryContext = createContext<SealedLibrary | null>(null)

export function useSealedLibrary() {
  const library = useContext(SealedLibraryContext)
  if (!library) throw new Error('SealedLibraryProvider is required')
  return library
}
