import {
  amazonProductUrlFromIsbn,
  amazonSearchUrl,
} from '../../../../shared/amazon-url'
import type { Contributor } from '../../../../shared/book-contributors'
import type {
  BookGenre,
  GenreClues,
} from '../../../../shared/book-classification'
import { looksLikePriceCode } from '../../../../shared/price-code'
import { priceValue } from '#/components/price-input'
import {
  bookFieldsRequest,
  emptyBookFields,
} from '#/components/book-fields/book-fields-draft'
import type { BookFieldsDraft } from '#/components/book-fields/book-fields-draft'
import type { PriceDraft } from '#/components/price-input'

import { textOf } from '#/lib/text/text'
import bookRegistrationText from '#/text/book-registration.gen'

const say = textOf(bookRegistrationText)
// The form for registering a book, and what it sends.

export interface RegistrationDraft extends BookFieldsDraft {
  metadataSource: 'manual' | 'openbd' | 'ndl' | 'google_books'
  metadataSourceId: string
  acquisitionCondition: 'unknown' | 'new' | 'used'
  purchasePrice: string
  /** 価格なし or 価格不明 instead of yen. */
  priceKind: PriceDraft['kind']
}

export const emptyDraft: RegistrationDraft = {
  ...emptyBookFields,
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
  if (status === 409) return say('registration-draft.message')
  if (status === 400) return say('registration-draft.message-2')
  return say('registration-draft.message-3')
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
    draft.authors.length === 0 && say('registration-draft.filter'),
    !draft.publisher && say('registration-draft.filter-2'),
    !draft.publishedDate && say('registration-draft.filter-3'),
    !draft.coverImageUrl && say('registration-draft.filter-4'),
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
    ...bookFieldsRequest(draft),
    metadataSource: draft.metadataSource,
    metadataSourceId: draft.metadataSourceId || null,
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
