import { bookOf } from './book-of'
import type { PublicBook } from '../../../shared/public-account'
import { shelfViewOf } from '../../../shared/list-view'
import { maxShelfBooks } from './shelf-limits'

/**
 * `{"shelf":1,"books":[...],"view":{...}}` as the browser sends it,
 * checked; a view that is not valid is left out.
 */
export function shelfOf(value: unknown) {
  if (typeof value !== 'object' || value === null) return undefined
  const { shelf, books, view } = value as {
    shelf?: unknown
    books?: unknown
    view?: unknown
  }
  if (shelf !== 1 || !Array.isArray(books) || books.length > maxShelfBooks)
    return undefined
  const checked = books.map(bookOf)
  if (checked.includes(undefined)) return undefined
  const shown = shelfViewOf(view)
  return {
    shelf: 1 as const,
    books: checked as PublicBook[],
    ...(Object.keys(shown).length ? { view: shown } : {}),
  }
}
