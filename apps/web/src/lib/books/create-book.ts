import { normalizeAmazonProductUrl } from '../../../../shared/amazon-url'
import { canRate } from '../../../../shared/book-classification'
import {
  normalizeBookText,
  normalizeLabelNumber,
  normalizePublishedDate,
  normalizePublisher,
  normalizeTitleText,
} from '../../../../shared/book-text'
import { parsePriceCode } from '../../../../shared/price-code'
import type { BookContext } from './book-context'
import { normalizeIsbn } from '../../../../shared/ean13'
import { priceFields } from './book-codes'
import { viewOf } from './book-view'
import { writeBook } from './library-entries'
import type { Plan } from './library-entries'
import {
  duplicateIsbn,
  duplicateIssue,
  seriesRatingTenths,
} from './library-queries'
import { answer } from '../sealed-records/record-response'
import type { RecordResponse } from '../sealed-records/record-response'
import { magazineOf } from './magazine'
import { refuse } from './refusal'
import {
  authorsOf,
  has,
  listPriceOf,
  normalizeGenres,
  priceOf,
  ratingOf,
  statusOf,
  str,
  tagsOf,
  toTenths,
  urlOf,
  visibilityOf,
} from './request-fields'
import type { Body } from './request-fields'
import type {
  Condition,
  CopyStatus,
  Format,
  Language,
  MetadataSource,
  StoredBook,
} from './stored-book'

/** A new book (or magazine issue) from `POST /books`. */
export function planCreate(
  body: Body,
  { entries, now, newId, defaultVisibility }: BookContext,
): Plan<RecordResponse> {
  const live = entries.live()
  // A magazine issue has its 雑誌コード in place of an ISBN.
  const magazine = has(body, 'magazine')
    ? (magazineOf(body.magazine) ?? refuse(400, 'Invalid magazine'))
    : undefined
  const isbn13 = magazine ? null : normalizeIsbn(str(body, 'isbn'))
  if (!magazine && !isbn13) return refuse(400, 'Invalid ISBN-13')
  const title = normalizeTitleText(str(body, 'title'))
  if (!title) return refuse(400, 'Title is required')
  const priceCode = magazine ? null : str(body, 'priceCode')
  const price = priceFields(priceCode)
  if (priceCode && !price)
    return refuse(400, 'Invalid Japanese book price code')
  // A magazine's price before tax is sent as it is (its add-on).
  const magazinePrice = magazine ? listPriceOf(body.listPriceExTax) : undefined
  if (isbn13 && duplicateIsbn(live, isbn13))
    return refuse(409, 'ISBN already registered')
  if (magazine && duplicateIssue(live, magazine))
    return refuse(409, 'Issue already registered')
  const readingStatus = statusOf(body.readingStatus) ?? 'unread'
  const rating = ratingOf(body.rating)
  if (rating != null && !canRate(readingStatus))
    return refuse(400, 'Unread books cannot be rated')
  const genres = normalizeGenres(
    Array.isArray(body.genres) ? (body.genres as string[]) : [],
  )
  const seriesName = normalizeBookText(str(body, 'seriesName'))
  // Manga are rated as a whole series, so a new volume that is already
  // read starts with the rating the series has.
  const ratingTenths =
    rating !== undefined
      ? toTenths(rating)
      : genres.includes('manga') && seriesName && canRate(readingStatus)
        ? seriesRatingTenths(live, seriesName)
        : null
  const locationName = normalizeBookText(str(body, 'locationName'))
  const copiesInput = Array.isArray(body.copies)
    ? (body.copies as Body[])
    : [{}]
  const at = now()
  const metadataSource = (str(body, 'metadataSource') ??
    'manual') as MetadataSource
  const book: StoredBook = {
    schema: 1,
    isbn13,
    priceCode: price?.priceCode ?? null,
    cCode: price?.cCode ?? null,
    listPriceExTax: magazine
      ? (magazinePrice ?? null)
      : (price?.listPriceExTax ?? null),
    seriesName,
    volumeNumber: normalizeBookText(str(body, 'volumeNumber')),
    label: normalizeBookText(str(body, 'label')),
    labelNumber: normalizeLabelNumber(str(body, 'labelNumber')),
    language: (str(body, 'language') ?? 'ja') as Language,
    tags: has(body, 'tags') ? tagsOf(body.tags) : [],
    edition: normalizeBookText(str(body, 'edition')),
    title,
    subtitle: normalizeTitleText(str(body, 'subtitle')),
    publisher: normalizePublisher(str(body, 'publisher')),
    publishedDate: normalizePublishedDate(str(body, 'publishedDate')),
    description: str(body, 'description') || null,
    readingNote: null,
    coverImageUrl: urlOf(body.coverImageUrl) ?? null,
    coverApprovedUrl: null,
    metadataSource,
    metadataSourceId: str(body, 'metadataSourceId') ?? null,
    amazonUrl: urlOf(body.amazonUrl) ?? null,
    amazonProductUrl:
      urlOf(body.amazonProductUrl, normalizeAmazonProductUrl) ?? null,
    authors: has(body, 'authors') ? authorsOf(body.authors) : [],
    copies: copiesInput.map((copy) => {
      const condition = (copy.acquisitionCondition ?? 'new') as Condition
      // A new copy sent without a price costs what the price code
      // (a magazine's add-on) says; an explicit null stays 未入力.
      const paid =
        copy.purchasePrice === undefined
          ? {
              purchasePrice:
                condition === 'new'
                  ? magazine
                    ? (magazinePrice ?? null)
                    : (parsePriceCode(priceCode)?.price ?? null)
                  : null,
              priceStatus: null,
            }
          : priceOf(copy.purchasePrice)
      return {
        id: newId(),
        format: (copy.format ?? 'paper') as Format,
        quantity: typeof copy.quantity === 'number' ? copy.quantity : 1,
        status: (copy.status ?? 'owned') as CopyStatus,
        acquisitionCondition: condition,
        ...paid,
        locationName,
        acquiredDate: (copy.acquiredDate as string | undefined) ?? null,
        notes: (copy.notes as string | undefined) ?? null,
      }
    }),
    readingStatus,
    genres,
    ratingTenths,
    temporaryLocation: null,
    temporaryLocationAt: null,
    visibility:
      visibilityOf(body.visibility) ?? defaultVisibility?.() ?? 'private',
    ...(magazine ? { magazine } : {}),
    createdAt: at,
    updatedAt: at,
  }
  const id = newId()
  return {
    changes: [writeBook(id, 0n, book)],
    result: () => answer(201, viewOf(id, book)),
  }
}
