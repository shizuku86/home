import { bookLanguages } from '../books/book-language'
import { bookGenres } from '../../../../shared/book-classification'
import type { ListedBook } from '../library-cache'
import { shelfMagazineOf } from './shelf-book'
import type { ShelfBook } from './shelf-book'

const genreSet = new Set<string>(bookGenres)
const languages = new Set<string>(bookLanguages)

/** A shelf's issue as a book of the list: no barcode is ever shared. */
function withMagazine(value: unknown): Pick<ListedBook, 'magazine'> {
  const magazine = shelfMagazineOf(value)
  return magazine ? { magazine: { ...magazine, jan: null } } : {}
}

/**
 * A shelf as books for the library's list (search, filters, sorts). Built
 * from the shelf alone, so nothing the owner kept private can be in it.
 */
export function shelfBooks(shelf: ShelfBook[]): ListedBook[] {
  const text = (value: unknown) =>
    typeof value === 'string' && value ? value : null
  return shelf.map((book, index) => ({
    id: `shelf-${index}`,
    isbn13: text(book.isbn13),
    title: String(book.title),
    publisher: text(book.publisher),
    coverImageUrl: text(book.coverImageUrl),
    amazonUrl: null,
    amazonProductUrl: null,
    seriesName: text(book.seriesName),
    volumeNumber: text(book.volumeNumber),
    label: text(book.label),
    labelNumber: text(book.labelNumber),
    language: (languages.has(String(book.language))
      ? book.language
      : 'ja') as ListedBook['language'],
    tags: Array.isArray(book.tags) ? book.tags.map(String) : [],
    edition: null,
    authors: Array.isArray(book.authors)
      ? book.authors.map((name) => ({ name: String(name) }))
      : [],
    copies: [],
    readingStatus: book.readingStatus as ListedBook['readingStatus'],
    genres: (Array.isArray(book.genres) ? book.genres : []).filter((g) =>
      genreSet.has(g),
    ) as ListedBook['genres'],
    rating: typeof book.rating === 'number' ? book.rating : null,
    publishedDate: text(book.publishedDate),
    createdAt: text(book.addedOn) ?? undefined,
    ...withMagazine(book.magazine),
  }))
}
