import { Link } from '@tanstack/react-router'

import { formatAuthors } from '#/components/author-input'
import { BookCover } from '#/components/book-cover'
import type { ListedBook } from '#/lib/library-cache'
import { cn } from '#/lib/utils'
import { readingStatusOf } from '../../../../shared/book-order'
import { readingStatusLabels } from '../../../../shared/book-classification'
import { encodeBookId } from '../../../../shared/book-url-id'
import { volumeRange } from '../../../../shared/series-groups'
import type { ListEntry } from '../../../../shared/series-groups'
import { NewRatingStars, NewRatingSummary } from './new-rating'
import { useNewRightPanel } from '../new-right-panel'
import { pickBook } from './pick-book'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

/**
 * A book's link: its details in the right column (`pickBook`), slid in
 * from the right where the column is not beside the page; its page with
 * Ctrl, ⌘ or Shift.
 */
export function BookLink({
  book,
  onPick,
  className,
  children,
}: {
  book: ListedBook
  onPick: (id: string) => void
  className?: string
  children: React.ReactNode
}) {
  const panel = useNewRightPanel()
  return (
    <Link
      to="/new/library/$bookId"
      params={{ bookId: encodeBookId(book.id) }}
      className={className}
      onClick={(event) => pickBook(event, book, onPick, panel.open)}
    >
      {children}
    </Link>
  )
}

/** `3冊（1〜3巻）`, or `3冊` without numbered volumes. */
function seriesLine(books: ListedBook[]) {
  const range = volumeRange(books)
  return say('table.series', {
    count: books.length,
    range: range ? say('table.range', { range }) : '',
  })
}

const thumb =
  'flex h-12 w-8 shrink-0 overflow-hidden rounded-[2px] border border-n-line bg-n-surface'
const cell = 'px-2 py-2 align-middle'

/**
 * The books as a table, one row each (a series once, unless opened): a
 * small cover, the title, the authors and the rest. A row is pressed
 * anywhere as its title's link.
 */
export function LibraryTable({
  entries,
  picked,
  onPick,
  onExpand,
}: {
  entries: ListEntry<ListedBook>[]
  picked: string | undefined
  onPick: (id: string) => void
  onExpand: (seriesName: string) => void
}) {
  // A press on the row, not on its link or button, goes through the
  // link or button (keyboard users have those).
  const viaRow = (event: React.MouseEvent<HTMLTableRowElement>) => {
    if ((event.target as Element).closest('a, button')) return
    event.currentTarget.querySelector<HTMLElement>('a, button')?.click()
  }
  return (
    <div className="px-2 py-2 sm:px-4">
      <table aria-label={say('table')} className="w-full text-n-sm">
        <thead className="text-left text-n-xs text-n-muted">
          <tr className="border-b border-n-line">
            <th scope="col" className={cn(cell, 'w-10')}>
              <span className="sr-only">{say('table.cover')}</span>
            </th>
            <th scope="col" className={cell}>
              {say('table.title')}
            </th>
            <th scope="col" className={cn(cell, 'hidden sm:table-cell')}>
              {say('table.authors')}
            </th>
            <th scope="col" className={cn(cell, 'hidden md:table-cell')}>
              {say('table.publisher')}
            </th>
            <th scope="col" className={cn(cell, 'hidden sm:table-cell')}>
              {say('table.status')}
            </th>
            <th scope="col" className={cell}>
              {say('table.rating')}
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) =>
            entry.kind === 'series' ? (
              <tr
                key={`series:${entry.seriesName}`}
                className="cursor-pointer border-b border-n-line hover:bg-n-surface"
                onClick={viaRow}
              >
                <td className={cell}>
                  <div className={thumb}>
                    <BookCover
                      book={entry.books[0]}
                      iconClassName="size-4 text-n-muted"
                    />
                  </div>
                </td>
                <td className={cell}>
                  <button
                    type="button"
                    aria-label={say('series-open', {
                      name: entry.seriesName,
                      count: entry.books.length,
                    })}
                    className="text-left font-bold hover:underline focus-visible:outline-2 focus-visible:outline-n-accent"
                    onClick={() => onExpand(entry.seriesName)}
                  >
                    {entry.seriesName}
                  </button>
                  <span className="block text-n-xs text-n-muted">
                    {seriesLine(entry.books)}
                  </span>
                </td>
                <td className={cn(cell, 'hidden sm:table-cell')}>
                  {formatAuthors(entry.books[0].authors)}
                </td>
                <td className={cn(cell, 'hidden md:table-cell')}>
                  {entry.books[0].publisher}
                </td>
                <td className={cn(cell, 'hidden sm:table-cell')} />
                <td className={cell}>
                  <NewRatingSummary summary={entry.rating} />
                </td>
              </tr>
            ) : (
              <tr
                key={entry.book.id}
                aria-current={entry.book.id === picked ? 'true' : undefined}
                className={cn(
                  'cursor-pointer border-b border-n-line hover:bg-n-surface',
                  entry.book.id === picked && 'bg-n-surface',
                )}
                onClick={viaRow}
              >
                <td className={cell}>
                  <div className={thumb}>
                    <BookCover
                      book={entry.book}
                      iconClassName="size-4 text-n-muted"
                    />
                  </div>
                </td>
                <td className={cell}>
                  <BookLink
                    book={entry.book}
                    onPick={onPick}
                    className="hover:underline focus-visible:outline-2 focus-visible:outline-n-accent"
                  >
                    {entry.book.title}
                  </BookLink>
                  {entry.book.volumeNumber && (
                    <span className="ml-1 text-n-xs text-n-muted">
                      {say('table.volume', {
                        volume: entry.book.volumeNumber,
                      })}
                    </span>
                  )}
                  {/* Narrow, the authors are under the title. */}
                  <span className="block text-n-xs text-n-muted sm:hidden">
                    {formatAuthors(entry.book.authors)}
                  </span>
                </td>
                <td className={cn(cell, 'hidden sm:table-cell')}>
                  {formatAuthors(entry.book.authors)}
                </td>
                <td className={cn(cell, 'hidden md:table-cell')}>
                  {entry.book.publisher}
                </td>
                <td className={cn(cell, 'hidden sm:table-cell')}>
                  {readingStatusLabels[readingStatusOf(entry.book)]}
                </td>
                <td className={cell}>
                  <NewRatingStars rating={entry.book.rating} />
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}
