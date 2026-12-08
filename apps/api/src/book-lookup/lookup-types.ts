import type { Contributor } from '../../../shared/book-contributors'
import type { SeriesHint } from '../../../shared/book-series'

export type MetadataProvider = 'openbd' | 'ndl' | 'google_books'

/** One provider's view of a book. Every field may be missing. */
export interface ProviderRecord {
  source: MetadataProvider
  sourceId: string
  title: string | null
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  coverImageUrl: string | null
  authors: Contributor[]
  /** Raw catalog clues (label, volume, classification) for series inference. */
  seriesHints: SeriesHint[]
}

export interface BookLookupResult {
  isbn13: string
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  coverImageUrl: string | null
  metadataSource: MetadataProvider
  metadataSourceId: string
  amazonUrl: string
  amazonProductUrl: string | null
  authors: Contributor[]
  seriesHints: SeriesHint[]
}
