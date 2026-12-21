import type { Language } from './book-language'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../../shared/book-classification'
import type { Contributor } from '../../../../shared/book-contributors'
import type { StoredMagazine } from './magazine'

// A book as stored (encrypted) in one item of the user's private audience
// (docs/e2ee-design.md stage 4): everything about it is inside it.

export const BOOK_KIND = 1

/** Who sees a book: its owner only, or also the followers (4.9). */
export type Visibility = 'public' | 'private'

export type { Language }
export type Format = 'paper' | 'ebook' | 'audiobook'
export type CopyStatus = 'owned' | 'loaned' | 'removed'
export type Condition = 'unknown' | 'new' | 'used'
export type MetadataSource = 'manual' | 'openbd' | 'ndl' | 'google_books'
export type PriceStatus = 'none' | 'unknown'

/** One copy, as stored in its book. */
export interface StoredCopy {
  id: string
  format: Format
  quantity: number
  status: CopyStatus
  acquisitionCondition: Condition
  purchasePrice: number | null
  priceStatus: PriceStatus | null
  locationName: string | null
  acquiredDate: string | null
  notes: string | null
}

/**
 * What a book says about itself and its reading, the same as stored and as
 * the pages receive it.
 */
export interface BookDetails {
  isbn13: string | null
  priceCode: string | null
  cCode: string | null
  listPriceExTax: number | null
  seriesName: string | null
  volumeNumber: string | null
  label: string | null
  labelNumber: string | null
  language: Language
  tags: string[]
  edition: string | null
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  readingNote: string | null
  coverImageUrl: string | null
  metadataSource: MetadataSource
  metadataSourceId: string | null
  amazonUrl: string | null
  amazonProductUrl: string | null
  authors: Contributor[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
}

/** A book as stored (encrypted) in its item: version 1 of the format. */
export interface StoredBook extends BookDetails {
  schema: 1
  /** The cover the user judged good; it counts only while it is the cover. */
  coverApprovedUrl: string | null
  copies: StoredCopy[]
  /** Kept while the book is 積読, but shown only once it is read. */
  ratingTenths: number | null
  temporaryLocation: string | null
  temporaryLocationAt: number | null
  /**
   * Whether followers see the book on the shelf (4.9). Books stored before
   * this existed have none, and are private.
   */
  visibility?: Visibility
  /**
   * The added accounts (personas after the main one) whose followers see
   * the book too (docs/accounts-design.md A2). None when left out.
   */
  shownTo?: string[]
  /** A magazine issue; books have none. */
  magazine?: StoredMagazine
  createdAt: number
  updatedAt: number
}

/** Reads a stored book, refusing a format this version does not know. */
export function parseStored(json: string): StoredBook {
  const value = JSON.parse(json) as Partial<StoredBook>
  if (value.schema !== 1 || typeof value.title !== 'string')
    throw new Error('unknown book format')
  return value as StoredBook
}
