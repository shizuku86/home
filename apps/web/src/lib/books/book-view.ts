import { isoOf } from '../sealed-records/record-times'
import { canRate } from '../../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../../shared/book-classification'
import type { Contributor } from '../../../../shared/book-contributors'
import type { StoredMagazine } from './magazine'
import type {
  Language,
  MetadataSource,
  StoredBook,
  StoredCopy,
  Visibility,
} from './stored-book'

/** A book as the pages receive it (the books API's `bookSchema`). */
export interface BookView {
  id: string
  isbn13: string | null
  priceCode: string | null
  cCode: string | null
  listPriceExTax: number | null
  seriesId: string | null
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
  coverApproved: boolean
  metadataSource: MetadataSource
  metadataSourceId: string | null
  amazonUrl: string | null
  amazonProductUrl: string | null
  authors: Contributor[]
  copies: (Omit<StoredCopy, 'locationName'> & {
    locationId: string | null
    locationName: string | null
  })[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
  rating: number | null
  /** The score as stored, also while 積読 (when `rating` shows none). */
  keptRating?: number | null
  locationName: string | null
  temporaryLocation: string | null
  temporaryLocationAt: string | null
  visibility: Visibility
  /** The added accounts whose followers see it; `visibility` is the main's. */
  shownTo: string[]
  /** A magazine issue (雑誌); books have none. */
  magazine?: StoredMagazine
  createdAt: string
  updatedAt: string
}

/** `id` is the series name: series exist only as names in the books. */
export const seriesIdOf = (name: string | null) => name

export function viewOf(id: string, book: StoredBook): BookView {
  return {
    id,
    isbn13: book.isbn13,
    priceCode: book.priceCode,
    cCode: book.cCode,
    listPriceExTax: book.listPriceExTax,
    seriesId: seriesIdOf(book.seriesName),
    seriesName: book.seriesName,
    volumeNumber: book.volumeNumber,
    label: book.label,
    labelNumber: book.labelNumber,
    temporaryLocation: book.temporaryLocation,
    temporaryLocationAt:
      book.temporaryLocationAt === null
        ? null
        : isoOf(book.temporaryLocationAt),
    visibility: book.visibility ?? 'private',
    shownTo: book.shownTo ?? [],
    language: book.language,
    tags: [...book.tags].sort(),
    edition: book.edition,
    title: book.title,
    subtitle: book.subtitle,
    publisher: book.publisher,
    publishedDate: book.publishedDate,
    description: book.description,
    readingNote: book.readingNote,
    coverImageUrl: book.coverImageUrl,
    coverApproved:
      !!book.coverImageUrl && book.coverApprovedUrl === book.coverImageUrl,
    metadataSource: book.metadataSource,
    metadataSourceId: book.metadataSourceId,
    amazonUrl: book.amazonUrl,
    amazonProductUrl: book.amazonProductUrl,
    authors: book.authors.map((a) => ({ name: a.name, role: a.role })),
    copies: book.copies.map((copy) => ({
      ...copy,
      locationId: copy.locationName,
    })),
    readingStatus: book.readingStatus,
    genres: book.genres,
    // A 積読 book keeps its stored score but shows none until it is read.
    rating:
      canRate(book.readingStatus) && book.ratingTenths !== null
        ? book.ratingTenths / 10
        : null,
    keptRating: book.ratingTenths === null ? null : book.ratingTenths / 10,
    locationName: book.copies.map((c) => c.locationName).find(Boolean) ?? null,
    ...(book.magazine ? { magazine: { ...book.magazine } } : {}),
    createdAt: isoOf(book.createdAt),
    updatedAt: isoOf(book.updatedAt),
  }
}
