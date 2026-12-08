import { readStored, writeStored } from './stored'
import type { BookListView } from './book-list/book-list-view'

/**
 * The list's sort and filters, kept while the user stays in the library
 * (opening a book and coming back) and forgotten once they leave it, or
 * sign out.
 */
const key = 'library-list-view'

export function rememberListView(view: BookListView) {
  writeStored('session', key, view)
}

export function recallListView(): Record<string, unknown> | null {
  const value = readStored<unknown>('session', key)
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : null
}

export function forgetListView() {
  writeStored('session', key, undefined)
}
