import type { BookView } from '../books/book-view'
import type { Visibility } from '../books/stored-book'
import type { ListDefaults, ListKind } from '../../../../shared/list-view'
import type { ShelfSettings } from '../shelf/shelf-settings'

/** What this user's vault keeps for the library. */
export interface LibraryVault {
  /** Who sees a newly added book (4.9); private when unset. */
  libraryDefaults?: { visibility: Visibility }
  /** How each list is shown when its address does not say. */
  listDefaults?: Partial<Record<ListKind, ListDefaults>>
  /**
   * How each account shows its shelf (`ShelfSettings`), by persona: the
   * user's ID for the main account.
   */
  shelfSettings?: Record<string, unknown>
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
  /** How accounts show their shelves, as about to be saved, by persona. */
  shelf?: Record<string, ShelfSettings>
}
