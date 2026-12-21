import { bookCompare } from '../../shared/book-order'
import { defaultSort } from '../../shared/book-sorts'
import type { ListDefaults } from '../../shared/list-view'
import type { PublicBook } from '../../shared/public-account'
import { groupBySeries } from '../../shared/series-groups'
import type { ListEntry } from '../../shared/series-groups'

/** A book as the order reads it: its day of adding as `createdAt`. */
export type ShelfEntryBook = PublicBook & { createdAt: string | null }

/**
 * A list of the page (books, or magazines) in the order the owner chose
 * for others, each series once if they chose so. Unchosen, every book is
 * shown on its own, by series and volume (magazines by issue).
 */
export function shelfEntries(
  books: readonly PublicBook[],
  view: ListDefaults | undefined,
): ListEntry<ShelfEntryBook>[] {
  const sorted = books
    .map((book) => ({ ...book, createdAt: book.addedOn }))
    .sort(bookCompare[view?.sort ?? defaultSort])
  return view?.group === 'series'
    ? groupBySeries(sorted)
    : sorted.map((book) => ({ kind: 'book', book }))
}
