import type { LibraryEntries } from './library-entries'
import type { Visibility } from './stored-book'

/** What the changes to the books are planned with. */
export interface BookContext {
  entries: LibraryEntries
  now: () => number
  newId: () => string
  /** Who sees a new book when the request does not say (private if unset). */
  defaultVisibility?: () => Visibility
}
