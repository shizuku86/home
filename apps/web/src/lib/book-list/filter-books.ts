import { amazonLinkState } from '../../../../shared/amazon-url'
import type { ListedBook } from '../library-cache'
import type { BookListView } from './book-list-view'
import { bookCompare, readingStatusOf } from '../../../../shared/book-order'
import { defaultSort } from '../../../../shared/book-sorts'
import { bookLocations } from './book-places'
import { coverState } from './cover-state'
import { priceState } from './price-state'

/** Lowercase and fold full-width forms so `ＷＩＮＤ` finds `WIND`. */
function fold(value: string) {
  return value.normalize('NFKC').toLowerCase()
}

function searchText(book: ListedBook) {
  return fold(
    [
      book.title,
      book.seriesName,
      book.label,
      book.labelNumber,
      book.publisher,
      book.temporaryLocation,
      book.isbn13,
      ...bookLocations(book),
      ...book.authors.map((author) => author.name),
      ...book.tags,
    ]
      .filter(Boolean)
      .join('\n'),
  )
}

export function filterBooks(books: ListedBook[], view: BookListView) {
  const words = fold(view.q ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const statuses = view.status?.length ? new Set(view.status) : null
  const genres = view.genre?.length ? new Set(view.genre) : null
  const series = view.series?.length ? new Set(view.series) : null
  const labels = view.label?.length ? new Set(view.label) : null
  const publishers = view.publisher?.length ? new Set(view.publisher) : null
  const authors = view.author?.length ? new Set(view.author) : null
  const places = view.location?.length ? new Set(view.location) : null
  const byPlace = places || view.unplaced
  const conditions = view.condition?.length ? new Set(view.condition) : null
  const prices = view.price?.length ? new Set(view.price) : null
  const covers = view.cover?.length ? new Set(view.cover) : null
  const amazonLinks = view.amazon?.length ? new Set(view.amazon) : null
  // Both are about one copy, so 新品 + 未入力 finds a new copy with no price,
  // not a book with a new copy and some other copy without one.
  const copyMatches = (copy: ListedBook['copies'][number]) =>
    (!conditions || conditions.has(copy.acquisitionCondition)) &&
    (!prices || prices.has(priceState(copy)))
  const ranged = view.ratingMin != null || view.ratingMax != null
  const byRating = ranged || view.unrated
  const ratingMatches = (rating: number | null | undefined) =>
    rating == null
      ? !!view.unrated
      : ranged &&
        rating >= (view.ratingMin ?? 1) &&
        rating <= (view.ratingMax ?? 5)
  return books.filter((book) => {
    if ((conditions || prices) && !book.copies.some(copyMatches)) return false
    if (byRating && !ratingMatches(book.rating)) return false
    if (covers && !covers.has(coverState(book))) return false
    if (
      amazonLinks &&
      !amazonLinks.has(amazonLinkState(book.isbn13, book.amazonProductUrl))
    )
      return false
    if (statuses && !statuses.has(readingStatusOf(book))) return false
    if (genres && !(book.genres ?? []).some((genre) => genres.has(genre)))
      return false
    if (series && !(book.seriesName && series.has(book.seriesName)))
      return false
    if (labels && !(book.label && labels.has(book.label))) return false
    if (publishers && !(book.publisher && publishers.has(book.publisher)))
      return false
    if (authors && !book.authors.some((author) => authors.has(author.name)))
      return false
    if (byPlace) {
      const kept = bookLocations(book)
      const placed = places && kept.some((name) => places.has(name))
      const unplaced = view.unplaced && kept.length === 0
      if (!placed && !unplaced) return false
    }
    if (words.length === 0) return true
    const text = searchText(book)
    return words.every((word) => text.includes(word))
  })
}

export function filterAndSortBooks(books: ListedBook[], view: BookListView) {
  // Array#sort is stable, so ties keep the server's order.
  return filterBooks(books, view).sort(bookCompare[view.sort ?? defaultSort])
}
