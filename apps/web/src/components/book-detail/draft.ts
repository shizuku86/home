import { normalizeAmazonProductUrl } from '../../../../shared/amazon-product-url'
import { amazonProductUrlFromIsbn } from '../../../../shared/book-metadata'
import { authorsForRequest } from '#/components/author-input'
import { emptyPrice, priceDraft, priceValue } from '#/components/price-input'
import type { PriceValue } from '#/components/price-input'
import type { Book, BookDraft } from './types'

/** The price every copy shares, or undefined when they differ or none exist. */
export function sharedPrice(book: Book): PriceValue | undefined {
  const prices = [
    ...new Set(
      book.copies.map((copy) =>
        priceValue(priceDraft(copy.purchasePrice, copy.priceStatus)),
      ),
    ),
  ]
  return prices.length === 1 ? prices[0] : undefined
}

export function toDraft(book: Book): BookDraft {
  return {
    isbn: book.isbn13 ?? '',
    priceCode: book.priceCode ?? '',
    seriesName: book.seriesName ?? '',
    volumeNumber: book.volumeNumber ?? '',
    label: book.label ?? '',
    labelNumber: book.labelNumber ?? '',
    language: book.language,
    tags: book.tags,
    title: book.title,
    subtitle: book.subtitle ?? '',
    publisher: book.publisher ?? '',
    publishedDate: book.publishedDate ?? '',
    description: book.description ?? '',
    coverImageUrl: book.coverImageUrl ?? '',
    amazonUrl: book.amazonUrl ?? '',
    // Older records get the ISBN-derived product page when they are edited.
    amazonProductUrl:
      book.amazonProductUrl ??
      (book.isbn13 ? amazonProductUrlFromIsbn(book.isbn13) : null) ??
      '',
    authors: book.authors,
    readingStatus: book.readingStatus ?? 'unread',
    genres: book.genres ?? [],
    locationName: book.locationName ?? '',
    price: (() => {
      const shared = sharedPrice(book)
      if (shared === undefined) return emptyPrice
      return typeof shared === 'string'
        ? priceDraft(null, shared)
        : priceDraft(shared, null)
    })(),
    priceTouched: false,
  }
}

/** The change a saved draft sends: empty fields as none. */
export function draftChange(book: Book, draft: BookDraft) {
  // The price goes only when it was changed, so a new price code can still
  // fill in copies without one.
  const shared = sharedPrice(book)
  const price = priceValue(draft.price)
  // Once edited, an empty box means 未入力 even when the copies differed.
  const priceChanged =
    draft.priceTouched && (shared === undefined || price !== shared)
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
    ...(priceChanged ? { purchasePrice: price } : {}),
  }
}
