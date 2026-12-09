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
  shownToOf,
  statusOf,
  str,
  tagsOf,
  toTenths,
  urlOf,
  visibilityOf,
} from './request-fields'
import type { Body } from './request-fields'
import type { Language, MetadataSource, StoredBook } from './stored-book'

/** A change to one book from `PATCH /books/{id}`. */
export function planUpdate(
  id: string,
  body: Body,
  { entries, now }: BookContext,
): Plan<RecordResponse> {
  const live = entries.live()
  const entry = entries.current(id)
  const existing = entry.value
  const book: StoredBook = {
    ...existing,
    tags: [...existing.tags],
    copies: existing.copies.map((c) => ({ ...c })),
  }
  const at = now()
  book.updatedAt = at
  const nextStatus = statusOf(body.readingStatus) ?? existing.readingStatus
  const rating = ratingOf(body.rating)
  if (rating != null && !canRate(nextStatus))
    return refuse(400, 'Unread books cannot be rated')
  if (has(body, 'title')) {
    const title = normalizeTitleText(str(body, 'title'))
    if (!title) return refuse(400, 'Title is required')
    book.title = title
  }
  if (body.isbn !== undefined) {
    const isbn = str(body, 'isbn')
    const isbn13 = isbn === null ? null : normalizeIsbn(isbn)
    if (isbn !== null && !isbn13) return refuse(400, 'Invalid ISBN-13')
    // A magazine has its 雑誌コード, never an ISBN.
    if (isbn13 && existing.magazine) return refuse(400, 'Invalid request')
    if (isbn13 && duplicateIsbn(live, isbn13, id))
      return refuse(409, 'ISBN already registered')
    book.isbn13 = isbn13
  }
  let newCopyPrice: { price: number | null; previous: number | null } = {
    price: null,
    previous: null,
  }
  // A magazine has no price code: its price before tax is its own field.
  if (existing.magazine && str(body, 'priceCode'))
    return refuse(400, 'Invalid request')
  if (has(body, 'priceCode') && !existing.magazine) {
    const priceCode = str(body, 'priceCode')
    const price = priceFields(priceCode)
    if (priceCode && !price)
      return refuse(400, 'Invalid Japanese book price code')
    book.priceCode = price?.priceCode ?? null
    book.cCode = price?.cCode ?? null
    book.listPriceExTax = price?.listPriceExTax ?? null
    newCopyPrice = {
      price: parsePriceCode(priceCode)?.price ?? null,
      previous: parsePriceCode(existing.priceCode)?.price ?? null,
    }
  }
  if (has(body, 'temporaryLocation')) {
    const place = normalizeBookText(str(body, 'temporaryLocation'))
    book.temporaryLocation = place
    book.temporaryLocationAt = place ? at : null
  }
  if (has(body, 'visibility')) {
    const visibility = visibilityOf(body.visibility)
    if (!visibility) return refuse(400, 'Invalid visibility')
    book.visibility = visibility
  }
  if (has(body, 'shownTo')) {
    const shownTo = shownToOf(body.shownTo)
    if (!shownTo) return refuse(400, 'Invalid shownTo')
    if (shownTo.length) book.shownTo = shownTo
    else delete book.shownTo
  }
  // An issue's 号 can be corrected (an old code only gave the year's
  // last digit); a book does not become a magazine, nor the reverse.
  if (has(body, 'magazine')) {
    const magazine = magazineOf(body.magazine)
    if (!magazine || !existing.magazine) return refuse(400, 'Invalid magazine')
    if (duplicateIssue(live, magazine, id))
      return refuse(409, 'Issue already registered')
    book.magazine = magazine
  }
  if (existing.magazine && has(body, 'listPriceExTax'))
    book.listPriceExTax = listPriceOf(body.listPriceExTax)
  if (has(body, 'seriesName'))
    book.seriesName = normalizeBookText(str(body, 'seriesName'))
  if (has(body, 'volumeNumber'))
    book.volumeNumber = normalizeBookText(str(body, 'volumeNumber'))
  if (has(body, 'label')) book.label = normalizeBookText(str(body, 'label'))
  if (has(body, 'labelNumber'))
    book.labelNumber = normalizeLabelNumber(str(body, 'labelNumber'))
  if (has(body, 'language')) book.language = body.language as Language
  if (has(body, 'edition'))
    book.edition = normalizeBookText(str(body, 'edition'))
  if (has(body, 'subtitle'))
    book.subtitle = normalizeTitleText(str(body, 'subtitle'))
  if (has(body, 'publisher'))
    book.publisher = normalizePublisher(str(body, 'publisher'))
  if (has(body, 'publishedDate'))
    book.publishedDate = normalizePublishedDate(str(body, 'publishedDate'))
  if (has(body, 'description'))
    book.description = (body.description as string | null) ?? null
  if (has(body, 'readingNote')) {
    const note = body.readingNote as string | null
    const next = note?.trim() ? note : null
    if (has(body, 'readingNoteBase')) {
      // Saved only over the note it was written on: another tab or
      // device may have saved a newer one.
      const baseNote = body.readingNoteBase as string | null
      const base = baseNote?.trim() ? baseNote : null
      if (existing.readingNote !== base)
        return refuse(409, 'The reading note was changed elsewhere', {
          readingNote: existing.readingNote,
        })
    }
    book.readingNote = next
  }
  if (has(body, 'coverImageUrl')) {
    book.coverImageUrl = urlOf(body.coverImageUrl) ?? null
    // A new cover is judged afresh, even if it later goes back.
    if (
      body.coverApproved === undefined &&
      book.coverImageUrl !== existing.coverImageUrl
    )
      book.coverApprovedUrl = null
  }
  if (body.coverApproved !== undefined)
    book.coverApprovedUrl = body.coverApproved ? book.coverImageUrl : null
  if (has(body, 'metadataSource'))
    book.metadataSource = body.metadataSource as MetadataSource
  if (has(body, 'metadataSourceId'))
    book.metadataSourceId = str(body, 'metadataSourceId') ?? null
  if (has(body, 'amazonUrl')) book.amazonUrl = urlOf(body.amazonUrl) ?? null
  if (has(body, 'amazonProductUrl'))
    book.amazonProductUrl =
      urlOf(body.amazonProductUrl, normalizeAmazonProductUrl) ?? null
  book.readingStatus = nextStatus
  if (Array.isArray(body.genres))
    book.genres = normalizeGenres(body.genres as string[])
  if (rating !== undefined) {
    book.ratingTenths = toTenths(rating)
  } else if (
    !canRate(existing.readingStatus) &&
    canRate(nextStatus) &&
    existing.ratingTenths === null &&
    book.genres.includes('manga') &&
    existing.seriesName &&
    !has(body, 'seriesName')
  ) {
    // A manga volume that has just been read takes the series' rating.
    book.ratingTenths = seriesRatingTenths(live, existing.seriesName, id)
  }
  if (newCopyPrice.price !== null) {
    // Only copies bought new whose price is empty or still the old
    // code's price; a price typed by hand stays.
    for (const copy of book.copies)
      if (
        copy.acquisitionCondition === 'new' &&
        copy.priceStatus === null &&
        (copy.purchasePrice === null ||
          copy.purchasePrice === newCopyPrice.previous)
      )
        copy.purchasePrice = newCopyPrice.price
  }
  if (body.purchasePrice !== undefined) {
    const paid = priceOf(body.purchasePrice)
    for (const copy of book.copies) Object.assign(copy, paid)
  }
  if (has(body, 'locationName')) {
    const place = normalizeBookText(str(body, 'locationName'))
    for (const copy of book.copies) copy.locationName = place
  }
  if (has(body, 'authors')) book.authors = authorsOf(body.authors)
  if (has(body, 'tags')) book.tags = tagsOf(body.tags)
  return {
    changes: [writeBook(id, entry.version, book)],
    result: () => answer(200, viewOf(id, book)),
  }
}
