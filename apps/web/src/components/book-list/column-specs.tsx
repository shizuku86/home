import { formatAuthors } from '#/components/author-input'
import {
  ReadingStatusBadge,
  formatGenres,
} from '#/components/book-classification-inputs'
import { RatingStars, RatingSummaryView } from '#/components/rating'
import { bookLocations } from '#/lib/book-list/book-places'
import { volumeRange } from '../../../../shared/series-groups'
import type { SeriesGroup } from '../../../../shared/series-groups'
import type { TableColumn } from '#/lib/book-list/table-columns'
import type { ListedBook } from '#/lib/library-cache'
import { StatusSummary } from '#/components/book-list/status-summary'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
const copyCount = (book: ListedBook) =>
  book.copies.reduce((total, copy) => total + copy.quantity, 0)

/** `2026-11-29` in local time from an ISO timestamp. */
function formatDay(iso: string | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The latest of a value over a series' books, such as its newest date. */
function latest(
  books: ListedBook[],
  read: (book: ListedBook) => string | null | undefined,
) {
  return books
    .map(read)
    .filter((value): value is string => !!value)
    .sort()
    .at(-1)
}

interface ColumnSpec {
  label: string
  className: string
  book: (book: ListedBook) => React.ReactNode
  series: (group: SeriesGroup<ListedBook>) => React.ReactNode
}

export const nowrap = 'px-3 py-2 whitespace-nowrap'

/** Cells for every column; the title cell is drawn by the table itself. */
export const columnSpecs: Record<Exclude<TableColumn, 'title'>, ColumnSpec> = {
  series: {
    get label() {
      return say('column-specs.label')
    },
    className: 'max-w-48 truncate px-3 py-2',
    book: (book) =>
      book.seriesName
        ? `${book.seriesName}${book.volumeNumber ? ` ${book.volumeNumber}` : ''}`
        : '',
    series: (group) => volumeRange(group.books) ?? '',
  },
  label: {
    get label() {
      return say('column-specs.label-2')
    },
    className: 'max-w-40 truncate px-3 py-2',
    book: (book) => [book.label, book.labelNumber].filter(Boolean).join(' '),
    series: (group) =>
      [...new Set(group.books.map((book) => book.label).filter(Boolean))].join(
        say('column-specs.join'),
      ),
  },
  authors: {
    get label() {
      return say('column-specs.label-3')
    },
    className: 'max-w-48 truncate px-3 py-2',
    book: (book) => formatAuthors(book.authors),
    series: (group) => formatAuthors(group.books[0].authors),
  },
  publisher: {
    get label() {
      return say('column-specs.label-4')
    },
    className: 'max-w-40 truncate px-3 py-2',
    book: (book) => book.publisher ?? '',
    series: (group) => group.books[0].publisher ?? '',
  },
  published: {
    get label() {
      return say('column-specs.label-5')
    },
    className: nowrap,
    book: (book) => book.publishedDate ?? '',
    series: (group) => latest(group.books, (book) => book.publishedDate) ?? '',
  },
  status: {
    get label() {
      return say('column-specs.label-6')
    },
    className: nowrap,
    book: (book) =>
      book.readingStatus && <ReadingStatusBadge status={book.readingStatus} />,
    series: (group) => <StatusSummary books={group.books} />,
  },
  genres: {
    get label() {
      return say('column-specs.label-7')
    },
    className: nowrap,
    book: (book) => formatGenres(book.genres),
    series: (group) => formatGenres(group.books[0].genres),
  },
  rating: {
    get label() {
      return say('column-specs.label-8')
    },
    className: nowrap,
    book: (book) => <RatingStars rating={book.rating} />,
    series: (group) => <RatingSummaryView summary={group.rating} />,
  },
  location: {
    get label() {
      return say('column-specs.label-9')
    },
    className: 'max-w-40 truncate px-3 py-2',
    book: (book) =>
      book.temporaryLocation
        ? say('column-specs.text', {
            temporaryLocation: book.temporaryLocation,
          })
        : bookLocations(book).join(say('column-specs.join')),
    series: (group) =>
      [...new Set(group.books.flatMap(bookLocations))].join(
        say('column-specs.join'),
      ),
  },
  copies: {
    get label() {
      return say('column-specs.label-10')
    },
    className: 'px-3 py-2 text-right tabular-nums',
    book: (book) => copyCount(book),
    series: (group) =>
      group.books.reduce((total, book) => total + copyCount(book), 0),
  },
  added: {
    get label() {
      return say('column-specs.label-11')
    },
    className: `${nowrap} tabular-nums`,
    book: (book) => formatDay(book.createdAt),
    series: (group) => formatDay(latest(group.books, (book) => book.createdAt)),
  },
  updated: {
    get label() {
      return say('column-specs.label-12')
    },
    className: `${nowrap} tabular-nums`,
    book: (book) => formatDay(book.updatedAt),
    series: (group) => formatDay(latest(group.books, (book) => book.updatedAt)),
  },
}
