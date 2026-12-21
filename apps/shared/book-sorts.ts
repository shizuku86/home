import { sharedLanguage } from './shared-language'
import { textIn } from './text-of'
import booksText from './text/books.gen'

// The orders a list of books can be put in, and their names (book-order.ts
// puts the books in them).

const say = textIn(booksText, sharedLanguage)

/** Each order's name, read when shown. */
export const bookSorts = {
  get series() {
    return say('sort.series')
  },
  get unreadFirst() {
    return say('sort.unread-first')
  },
  get readingFirst() {
    return say('sort.reading-first')
  },
  get rating() {
    return say('sort.rating')
  },
  get added() {
    return say('sort.added')
  },
  get updated() {
    return say('sort.updated')
  },
  get title() {
    return say('sort.title')
  },
  get published() {
    return say('sort.published')
  },
}
export type BookSort = keyof typeof bookSorts
export const defaultSort: BookSort = 'series'

/** Sorts by what only the owner has, left out of a shelf others see. */
export const ownerSorts = new Set<BookSort>(['updated'])
