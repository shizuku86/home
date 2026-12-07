import type { ListedBook } from '../library-cache'

/** Every place a book is kept: each copy can be somewhere else. */
export function bookLocations(book: ListedBook) {
  const names = book.copies.map((copy) => copy.locationName)
  return [...new Set([book.locationName, ...names].filter(Boolean))].map(String)
}
