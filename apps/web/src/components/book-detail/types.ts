import type { BookView } from '#/lib/books/book-view'
import type { Contributor } from '../../../../shared/book-contributors'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../../shared/book-classification'
import type { PriceDraft } from '#/components/price-input'

// The book as the detail page reads it, and the editor's draft of it.

/** The book as the pages receive it. */
export type Book = BookView
export type BookCopy = BookView['copies'][number]

export interface BookDraft {
  isbn: string
  priceCode: string
  seriesName: string
  volumeNumber: string
  label: string
  labelNumber: string
  language: Book['language']
  tags: string[]
  title: string
  subtitle: string
  publisher: string
  publishedDate: string
  description: string
  coverImageUrl: string
  amazonUrl: string
  amazonProductUrl: string
  authors: Contributor[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
  locationName: string
  /** For every copy; left empty when the copies differ. */
  price: PriceDraft
  /** Whether the price was edited: only then is it sent. */
  priceTouched: boolean
}

/** Names offered while typing, from the user's other books. */
export interface BookSuggestions {
  series: string[]
  tags: string[]
  locations: string[]
  authors: string[]
}

export const noSuggestions: BookSuggestions = {
  series: [],
  tags: [],
  locations: [],
  authors: [],
}
