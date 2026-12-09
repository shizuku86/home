import type { BookView } from '#/lib/books/book-view'
import type { PriceDraft } from '#/components/price-input'
import type { BookFieldsDraft } from '#/components/book-fields/book-fields-draft'

// The book as the detail page reads it, and the editor's draft of it.

/** The book as the pages receive it. */
export type Book = BookView
export type BookCopy = BookView['copies'][number]

export interface BookDraft extends BookFieldsDraft {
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
