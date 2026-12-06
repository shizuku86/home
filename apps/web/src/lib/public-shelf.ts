import type { BookView } from './sealed-books'
import { shelfOf } from './shelf'

// Public accounts (docs/accounts-design.md 4, A3): each public persona's
// shelf is copied in plain text for anyone to read, made here from the
// books (the server cannot read them) and replaced whole on each sync.

/**
 * Writes the shelf of each public persona. A failure is tried again later
 * (`incomplete`), except in a `strict` sync (one that narrows who sees a
 * book, before saving it), where it is thrown so nothing is saved. A
 * persona that stopped being public meanwhile (409) has no copy to write.
 */
export async function writePublicShelves({
  user,
  personas,
  books,
  write,
  strict,
}: {
  /** The user: their first persona shows the books made public. */
  user: string
  personas: { id: string; public: boolean }[]
  books: BookView[]
  write: (persona: string, shelf: string) => Promise<void>
  strict: boolean
}) {
  let incomplete = false
  for (const { id } of personas.filter((p) => p.public)) {
    try {
      await write(id, shelfOf(books, id === user ? undefined : id))
    } catch (cause) {
      if ((cause as { status?: number }).status === 409) continue
      if (strict) throw cause
      incomplete = true
    }
  }
  return { incomplete }
}
