import { bookLocations } from '#/lib/book-list/book-places'
import { temporaryPlaces } from '#/lib/book-list/options'
import type { ListedBook } from '#/lib/library-cache'
import type { TextField } from './bulk-fields'

function names(values: (string | null | undefined)[]) {
  return [...new Set(values.filter((value): value is string => !!value))].sort(
    (a, b) => a.localeCompare(b, 'ja'),
  )
}

/** Names offered while typing each text setting, from the books loaded. */
export function bulkSuggestions(
  books: ListedBook[],
  selectedIds: ReadonlySet<string>,
): Record<TextField | 'authors', string[]> {
  return {
    locationName: names(books.flatMap(bookLocations)),
    temporaryLocation: names([
      ...temporaryPlaces(),
      ...books.map((book) => book.temporaryLocation),
    ]),
    publisher: names(books.map((book) => book.publisher)),
    label: names(books.map((book) => book.label)),
    seriesName: names(books.map((book) => book.seriesName)),
    authors: names(
      books.flatMap((book) => book.authors.map((author) => author.name)),
    ),
    addTags: names(books.flatMap((book) => book.tags)),
    // Only the tags the chosen books have.
    removeTags: names(
      books
        .filter((book) => selectedIds.has(book.id))
        .flatMap((book) => book.tags),
    ),
  }
}
