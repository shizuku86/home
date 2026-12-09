import type { Language } from '#/lib/books/book-language'
import { normalizeAmazonProductUrl } from '../../../../shared/amazon-url'
import type { Contributor } from '../../../../shared/book-contributors'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../../shared/book-classification'
import { authorsForRequest } from '#/components/author-input'

// The details of a book as both its forms hold them (registering and
// editing), and as they send them: an empty box as none.

export interface BookFieldsDraft {
  isbn: string
  priceCode: string
  seriesName: string
  volumeNumber: string
  label: string
  labelNumber: string
  language: Language
  tags: string[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
  locationName: string
  title: string
  subtitle: string
  publisher: string
  publishedDate: string
  description: string
  coverImageUrl: string
  amazonUrl: string
  amazonProductUrl: string
  authors: Contributor[]
}

export const emptyBookFields: BookFieldsDraft = {
  isbn: '',
  priceCode: '',
  seriesName: '',
  volumeNumber: '',
  label: '',
  labelNumber: '',
  language: 'ja',
  tags: [],
  readingStatus: 'unread',
  genres: [],
  locationName: '',
  title: '',
  subtitle: '',
  publisher: '',
  publishedDate: '',
  description: '',
  coverImageUrl: '',
  amazonUrl: '',
  amazonProductUrl: '',
  authors: [],
}

/** The details as the library takes them: an empty box as none. */
export function bookFieldsRequest(draft: BookFieldsDraft) {
  return {
    isbn: draft.isbn || null,
    priceCode: draft.priceCode || null,
    seriesName: draft.seriesName || null,
    volumeNumber: draft.volumeNumber || null,
    label: draft.label || null,
    labelNumber: draft.labelNumber || null,
    language: draft.language,
    tags: draft.tags,
    readingStatus: draft.readingStatus,
    genres: draft.genres,
    locationName: draft.locationName || null,
    title: draft.title,
    subtitle: draft.subtitle || null,
    publisher: draft.publisher || null,
    publishedDate: draft.publishedDate || null,
    description: draft.description || null,
    coverImageUrl: draft.coverImageUrl || null,
    amazonUrl: draft.amazonUrl || null,
    amazonProductUrl: normalizeAmazonProductUrl(draft.amazonProductUrl) || null,
    authors: authorsForRequest(draft.authors),
  }
}
