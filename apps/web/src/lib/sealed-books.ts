import type { CatalogRecord } from '../../../shared/book-catalog'
import { LibraryEntries } from './books/library-entries'
import { listBooks } from './books/library-queries'
import { answerRequest } from './books/library-requests'
import type { LibraryStore } from './books/library-store'
import type { Visibility } from './books/stored-book'

// The library in encrypted storage (docs/e2ee-design.md stage 4). Each book
// is one item of the user's private audience, holding everything about it;
// series, tags and locations are names inside the books, and lists of them
// are built here. Requests keep the shape of the books API the pages were
// written against (docs/library-api.md); they are answered here (books/).

export interface SealedBooksDeps {
  store: LibraryStore
  audienceId: string
  /** The catalog record of an ISBN (the API's `/books/catalog`). */
  catalog: (isbn13: string) => Promise<CatalogRecord | null>
  now?: () => number
  newId?: () => string
  /** Who sees a new book when the request does not say (private if unset). */
  defaultVisibility?: () => Visibility
}

export function createSealedBooks(deps: SealedBooksDeps) {
  const entries = new LibraryEntries(deps.store, deps.audienceId)
  const context = {
    entries,
    now: deps.now ?? (() => Date.now()),
    newId: deps.newId ?? (() => crypto.randomUUID()),
    defaultVisibility: deps.defaultVisibility,
  }
  const list = () => listBooks(entries.live())

  return {
    request: (method: string, path: string, body?: unknown) =>
      answerRequest(context, deps.catalog, method, path, body),
    reload: () => entries.reload(),
    list,
    /** Every book, once the library is loaded (for the shelf, 4.9). */
    async all() {
      await entries.ensureLoaded()
      return list()
    },
    /**
     * The books with the library index they were read at: for a public
     * copy, which the server refuses if the library changed since (A3; a
     * tab open for long holds older books). `fresh` reads them again.
     */
    async snapshot(fresh = false) {
      if (fresh) entries.forget()
      await entries.ensureLoaded()
      return {
        books: list(),
        readAt: entries.latestIndex && {
          audienceId: deps.audienceId,
          ...entries.latestIndex,
        },
      }
    },
  }
}

export type SealedBooks = ReturnType<typeof createSealedBooks>
