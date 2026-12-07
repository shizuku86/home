import { bookOf } from './book-of'
import { maxShelfBooks } from './public-book'
import type { PublicBook } from './public-book'

/** `{"shelf":1,"books":[...]}` as the browser sends it, checked. */
export function shelfOf(value: unknown) {
  if (typeof value !== 'object' || value === null) return undefined
  const { shelf, books } = value as { shelf?: unknown; books?: unknown }
  if (shelf !== 1 || !Array.isArray(books) || books.length > maxShelfBooks)
    return undefined
  const checked = books.map(bookOf)
  if (checked.includes(undefined)) return undefined
  return { shelf: 1 as const, books: checked as PublicBook[] }
}
