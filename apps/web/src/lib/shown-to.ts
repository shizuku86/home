import type { BookView } from './books/book-view'
import type { SyncOptions } from './sealed-library/library-vault'

// Showing a book on an added account's shelf, or taking it off
// (docs/accounts-design.md A2-4). Taking it off narrows who sees it, so the
// shelf is written without the book first and the book saved only then: a
// save that fails leaves the shelf showing less, never more.

export class ShownToError extends Error {
  constructor(readonly step: 'shelf' | 'save') {
    super(step)
  }
}

export async function changeShownTo<T>({
  bookId,
  current,
  persona,
  show,
  sync,
  save,
}: {
  bookId: string
  current: string[]
  persona: string
  show: boolean
  sync: (options?: SyncOptions) => Promise<void>
  /** Saves the book with the new list; returns the saved book. */
  save: (shownTo: string[]) => Promise<T>
}): Promise<T> {
  const next = show
    ? [...new Set([...current, persona])]
    : current.filter((id) => id !== persona)
  if (!show)
    try {
      await sync({
        // This account's shelf must be written, or nothing is saved.
        required: persona,
        books: (books: BookView[]) =>
          books.map((b) => (b.id === bookId ? { ...b, shownTo: next } : b)),
      })
    } catch {
      throw new ShownToError('shelf')
    }
  let saved: T
  try {
    saved = await save(next)
  } catch {
    // Put back on the shelf as stored, if it was taken off first.
    sync().catch(() => undefined)
    throw new ShownToError('save')
  }
  // Shown on the shelf (once added) a moment later.
  sync().catch(() => undefined)
  return saved
}

/**
 * Makes a book public (shown to the main account's followers, and to
 * anyone if that account is public) or private. Made private, the shelves
 * are written without it first, and the book saved only then.
 */
export async function changeVisibility<T>({
  bookId,
  show,
  sync,
  save,
}: {
  bookId: string
  show: boolean
  sync: (options?: SyncOptions) => Promise<void>
  save: () => Promise<T>
}): Promise<T> {
  if (show) {
    let saved: T
    try {
      saved = await save()
    } catch {
      // As before: the shelves are brought in line with what is stored.
      sync().catch(() => undefined)
      throw new ShownToError('save')
    }
    sync().catch(() => undefined)
    return saved
  }
  return narrowFirst({
    books: (books) =>
      books.map((b) =>
        b.id === bookId ? { ...b, visibility: 'private' as const } : b,
      ),
    sync,
    save,
  })
}

/**
 * Saves a change that shows books to fewer people (made private, or
 * deleted): every shelf, the public copies too, is written as the change
 * leaves the books first, and the change saved only then. A save that
 * fails puts the shelves back as stored.
 */
export async function narrowFirst<T>({
  books,
  sync,
  save,
}: {
  /** The books as the change leaves them. */
  books: (books: BookView[]) => BookView[]
  sync: (options?: SyncOptions) => Promise<void>
  save: () => Promise<T>
}): Promise<T> {
  try {
    await sync({ books })
  } catch {
    throw new ShownToError('shelf')
  }
  let saved: T
  try {
    saved = await save()
  } catch {
    sync().catch(() => undefined)
    throw new ShownToError('save')
  }
  sync().catch(() => undefined)
  return saved
}

/**
 * Whether an added account shares the sleep records (A2-4c). Taking them
 * away narrows who sees them, so the account's shelf is written without
 * them first and the choice saved only then.
 */
export async function changeAccountSleep({
  persona,
  shared,
  sync,
  save,
}: {
  persona: string
  shared: boolean
  sync: (options?: SyncOptions) => Promise<void>
  save: (shared: boolean) => Promise<unknown>
}) {
  if (!shared) await sync({ sleep: { [persona]: false }, required: persona })
  await save(shared)
  if (shared) sync().catch(() => undefined)
}
