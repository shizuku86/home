import type { LibraryReadAt } from './personas/public-shelf-copy'
import type { BookView } from './books/book-view'
import { shelfOf } from './shelf/shelf-of'
import type { ShelfSettings } from './shelf/shelf-settings'

// Public accounts (docs/accounts-design.md 4, A3): each public persona's
// shelf is copied in plain text for anyone to read, made here from the
// books (the server cannot read them) and replaced whole on each sync.

export interface LibrarySnapshot {
  books: BookView[]
  /** The library index they were read at; absent before any was written. */
  readAt?: LibraryReadAt
}

const reasonOf = (cause: unknown) => (cause as { reason?: string }).reason

/**
 * Writes the shelf of each public persona. The server takes a copy only if
 * the library has not changed since its books were read: refused as out of
 * date, the books are read again and the copy tried once more. A failure is
 * tried again later (`incomplete`), except in a `strict` sync (one that
 * narrows who sees a book, before saving it), where it is thrown so nothing
 * is saved. A persona no longer public meanwhile has no copy to write.
 */
export async function writePublicShelves({
  user,
  personas,
  settings,
  read,
  write,
  strict,
}: {
  /** The user: their first persona shows the books made public. */
  user: string
  personas: { id: string; public: boolean }[]
  /** How each account shows its shelf. */
  settings: (persona: string) => ShelfSettings
  /** The books, read from the server again if `fresh`. */
  read: (fresh: boolean) => Promise<LibrarySnapshot>
  write: (
    persona: string,
    shelf: string,
    readAt: LibraryReadAt,
  ) => Promise<void>
  strict: boolean
}) {
  const shown = personas.filter((p) => p.public)
  let incomplete = false
  if (!shown.length) return { incomplete }
  let snapshot = await read(false)
  for (const { id } of shown) {
    for (let attempt = 1; ; attempt++) {
      try {
        // Nothing written yet: nothing to copy, and nothing to check by.
        if (!snapshot.readAt) break
        await write(
          id,
          shelfOf(snapshot.books, id === user ? undefined : id, settings(id)),
          snapshot.readAt,
        )
        break
      } catch (cause) {
        if (reasonOf(cause) === 'not-public') break
        if (reasonOf(cause) === 'stale' && attempt === 1) {
          snapshot = await read(true)
          continue
        }
        if (strict) throw cause
        incomplete = true
        break
      }
    }
  }
  return { incomplete }
}
