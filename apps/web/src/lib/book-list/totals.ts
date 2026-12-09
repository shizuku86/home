import type { ReadingStatus } from '../../../../shared/book-classification'
import type { ListedBook } from '../library-cache'
import { readingStatusOf } from '../../../../shared/book-order'
import { priceState } from './price-state'

/** What was paid for books bought new: price × quantity of each new copy. */
export function newPurchaseTotal(books: ListedBook[]) {
  let total = 0
  let copies = 0
  let unpriced = 0
  let unknown = 0
  for (const book of books) {
    for (const copy of book.copies) {
      if (copy.acquisitionCondition !== 'new') continue
      copies += copy.quantity
      const state = priceState(copy)
      if (state === 'unpriced') unpriced += copy.quantity
      else if (state === 'unknown') unknown += copy.quantity
      else if (state === 'priced')
        total += (copy.purchasePrice ?? 0) * copy.quantity
    }
  }
  return { total, copies, unpriced, unknown }
}

/** How many of the books have each reading status, such as `読了 70・積読 2`. */
export function statusCounts(books: ListedBook[]) {
  const counts = new Map<ReadingStatus, number>()
  for (const book of books)
    counts.set(
      readingStatusOf(book),
      (counts.get(readingStatusOf(book)) ?? 0) + 1,
    )
  return counts
}
