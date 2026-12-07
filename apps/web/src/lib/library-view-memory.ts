import type { BookListView } from './book-list/book-list-view'

/**
 * The list's sort and filters, kept while the user stays in the library
 * (opening a book and coming back) and forgotten once they leave it.
 * Stored per tab; the browser may refuse storage, so every access is
 * guarded and the list still works without it.
 */
const key = 'library-list-view'

export function rememberListView(view: BookListView) {
  try {
    sessionStorage.setItem(key, JSON.stringify(view))
  } catch {
    // Storage unavailable: nothing to remember.
  }
}

export function recallListView(): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    return value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

export function forgetListView() {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Storage unavailable: nothing to forget.
  }
}

/** True when the view has no search, filter, sort, or layout set. */
export function isDefaultView(view: BookListView) {
  return Object.values(view).every((value) => value === undefined)
}
