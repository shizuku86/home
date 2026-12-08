import type { Language } from '#/lib/books/book-language'
import { normalizeAmazonProductUrl } from '../../../../shared/amazon-product-url'
import {
  amazonProductUrlFromIsbn,
  amazonSearchUrl,
} from '../../../../shared/book-metadata'
import type { Contributor } from '../../../../shared/book-metadata'
import type {
  BookGenre,
  GenreClues,
  ReadingStatus,
} from '../../../../shared/book-classification'
import { looksLikePriceCode } from '../../../../shared/price-code'
import { authorsForRequest } from '#/components/author-input'
import { priceValue } from '#/components/price-input'
import type { PriceDraft } from '#/components/price-input'

// The form for registering a book, and what it sends.

export interface RegistrationDraft {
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
  metadataSource: 'manual' | 'openbd' | 'ndl' | 'google_books'
  metadataSourceId: string
  acquisitionCondition: 'unknown' | 'new' | 'used'
  purchasePrice: string
  /** 価格なし or 価格不明 instead of yen. */
  priceKind: PriceDraft['kind']
}

export const emptyDraft: RegistrationDraft = {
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
  metadataSource: 'manual',
  metadataSourceId: '',
  acquisitionCondition: 'new',
  purchasePrice: '',
  priceKind: 'amount',
}

export type Classification = Omit<GenreClues, 'cCode'> & {
  cCode: string | null
}

/** What the catalog lookup answers for an ISBN. */
export interface LookupResult {
  isbn13: string
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  coverImageUrl: string | null
  amazonUrl: string
  amazonProductUrl: string | null
  authors: Contributor[]
  metadataSource: 'openbd' | 'ndl' | 'google_books'
  metadataSourceId: string
  seriesName: string | null
  volumeNumber: string | null
  seriesSuggestedBy: 'catalog' | null
  labelName?: string | null
  labelNumber?: string | null
  authorsFromSeries?: boolean
  catalogAuthors?: Contributor[]
  genre: BookGenre | null
  classification: Classification
}

export function messageFromResponse(status: number) {
  if (status === 409) return 'このISBNの本はすでに登録されています。'
  if (status === 400) return 'ISBNを確認してください。'
  return '処理に失敗しました。少し待ってからもう一度お試しください。'
}

/** The price printed in a price code, as the purchase price to start from. */
export function priceFromCode(priceCode: string) {
  return looksLikePriceCode(priceCode)
    ? String(Number(priceCode.slice(7, 12)))
    : ''
}

/** Fields worth checking by hand after an automatic lookup. */
export function missingFields(
  draft: Pick<
    RegistrationDraft,
    'authors' | 'publisher' | 'publishedDate' | 'coverImageUrl'
  >,
) {
  return [
    draft.authors.length === 0 && '著者',
    !draft.publisher && '出版社',
    !draft.publishedDate && '出版日',
    !draft.coverImageUrl && '表紙',
  ].filter((field): field is string => !!field)
}

/** What the user (or a scan during the lookup) set, kept for the next book. */
function kept(current: RegistrationDraft) {
  return {
    priceCode: current.priceCode,
    priceKind: current.priceKind,
    locationName: current.locationName,
    acquisitionCondition: current.acquisitionCondition,
  }
}

/** The form for an ISBN the catalog does not know: typed in by hand. */
export function draftForUnknown(
  isbn: string,
  current: RegistrationDraft,
): RegistrationDraft {
  const isbn13 = isbn.replace(/[-\s]/g, '')
  return {
    ...emptyDraft,
    ...kept(current),
    isbn,
    purchasePrice: current.purchasePrice,
    amazonUrl: amazonSearchUrl(isbn13),
    amazonProductUrl: amazonProductUrlFromIsbn(isbn13) ?? '',
  }
}

/** The form filled from the catalog. */
export function draftFromLookup(
  found: LookupResult,
  current: RegistrationDraft,
  genres: BookGenre[] | null,
): RegistrationDraft {
  return {
    ...emptyDraft,
    isbn: found.isbn13,
    seriesName: found.seriesName ?? '',
    volumeNumber: found.volumeNumber ?? '',
    label: found.labelName ?? '',
    labelNumber: found.labelNumber ?? '',
    title: found.title,
    subtitle: found.subtitle ?? '',
    publisher: found.publisher ?? '',
    publishedDate: found.publishedDate ?? '',
    description: found.description ?? '',
    coverImageUrl: found.coverImageUrl ?? '',
    amazonUrl: found.amazonUrl,
    amazonProductUrl: found.amazonProductUrl ?? '',
    authors: found.authors,
    metadataSource: found.metadataSource,
    metadataSourceId: found.metadataSourceId,
    ...kept(current),
    purchasePrice: current.purchasePrice || priceFromCode(current.priceCode),
    genres: genres ?? (found.genre ? [found.genre] : []),
  }
}

/** The new book as the library takes it: one paper copy. */
export function registrationRequest(draft: RegistrationDraft) {
  return {
    isbn: draft.isbn,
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
    metadataSource: draft.metadataSource,
    metadataSourceId: draft.metadataSourceId || null,
    authors: authorsForRequest(draft.authors),
    copies: [
      {
        format: 'paper',
        quantity: 1,
        status: 'owned',
        acquisitionCondition: draft.acquisitionCondition,
        purchasePrice: priceValue({
          kind: draft.priceKind,
          text: draft.purchasePrice,
        }),
      },
    ],
  }
}
