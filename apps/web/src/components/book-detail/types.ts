import type { StoredMagazine } from '#/lib/books/magazine'
import type { Contributor } from '../../../../shared/book-metadata'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../../shared/book-classification'
import type { PriceDraft, PriceStatus } from '#/components/price-input'

// The book as the detail page reads it, and the editor's draft of it.

export interface BookCopy {
  id: string
  format: 'paper' | 'ebook' | 'audiobook'
  quantity: number
  status: 'owned' | 'loaned' | 'removed'
  acquisitionCondition: 'unknown' | 'new' | 'used'
  purchasePrice: number | null
  priceStatus?: PriceStatus | null
  locationName: string | null
  acquiredDate: string | null
  notes: string | null
}

export interface Book {
  id: string
  /** A magazine issue (雑誌); books have none. */
  magazine?: StoredMagazine
  isbn13: string | null
  priceCode: string | null
  cCode: string | null
  listPriceExTax: number | null
  seriesId: string | null
  seriesName: string | null
  volumeNumber: string | null
  label?: string | null
  labelNumber?: string | null
  /** Where the book is for now, such as `鞄の中`. */
  temporaryLocation?: string | null
  temporaryLocationAt?: string | null
  /** Only in the encrypted library (4.9). */
  visibility?: 'public' | 'private'
  /** The added accounts whose followers see it too (encrypted only). */
  shownTo?: string[]
  language: 'ja' | 'ko' | 'en' | 'other'
  tags: string[]
  edition: string | null
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  readingNote?: string | null
  coverImageUrl: string | null
  coverApproved?: boolean
  amazonUrl: string | null
  amazonProductUrl: string | null
  metadataSource: 'manual' | 'openbd' | 'ndl' | 'google_books'
  metadataSourceId: string | null
  authors: Contributor[]
  copies: BookCopy[]
  readingStatus?: ReadingStatus
  genres?: BookGenre[]
  rating?: number | null
  locationName?: string | null
}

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
