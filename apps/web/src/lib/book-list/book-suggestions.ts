import type { ListedBook } from '../library-cache'
import { bookLocations } from './book-places'

/**
 * Names to suggest while typing, from the books already loaded, the names
 * of the most recently updated books first. Close to the order of the
 * suggestion APIs, but not the same: those order places by when a copy or
 * place changed, so editing only a title moves its places up here alone.
 * Suggestions are only a help in typing, and building them here spares
 * four database reads on every visit.
 */
export function bookSuggestions(books: ListedBook[]) {
  const recent = [...books].sort((a, b) =>
    (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
  )
  const unique = (values: (string | null | undefined)[]) => [
    ...new Set(values.filter((value): value is string => !!value)),
  ]
  return {
    series: unique(recent.map((book) => book.seriesName)),
    tags: unique(recent.flatMap((book) => book.tags)),
    locations: unique(recent.flatMap(bookLocations)),
    authors: unique(
      recent.flatMap((book) => book.authors.map((author) => author.name)),
    ),
  }
}
