import type { ListedBook } from '#/lib/library-cache'
import { formatAuthors } from '#/components/author-input'
import { BookCover } from '#/components/book-cover'
import { RatingStars, RatingSummaryView } from '#/components/rating'
import { cn } from '#/lib/utils'
import { volumeRange } from '../../../../shared/series-groups'
import type { ListEntry } from '../../../../shared/series-groups'
import { BookLink } from '#/components/book-list/book-link'
import { SelectBox } from '#/components/book-list/select-box'
import type { Selection } from '#/components/book-list/selection'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/**
 * Large covers in rows, like a bookshop's shelf: the cover leads, with the
 * title and author under it. A series shows its first volume on a stack.
 */
export function CoverGrid({
  entries,
  selection,
  onExpand,
}: {
  entries: ListEntry<ListedBook>[]
  selection: Selection
  onExpand: (seriesName: string) => void
}) {
  const chosen = (ids: string[]) =>
    selection.state(ids) === 'all' &&
    'rounded-md ring-2 ring-primary ring-offset-2 ring-offset-background'
  return (
    <ul
      className="mt-4 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
      data-testid="cover-grid"
    >
      {entries.map((entry) =>
        entry.kind === 'series' ? (
          <li
            className={cn(
              'group/item relative min-w-0',
              chosen(entry.books.map((book) => book.id)),
            )}
            key={`series:${entry.seriesName}`}
          >
            <SelectBox
              ids={entry.books.map((book) => book.id)}
              label={say('book-table.check-cell', {
                seriesName: entry.seriesName,
                length: entry.books.length,
              })}
              selection={selection}
            />
            <button
              className="group block w-full text-left focus-visible:outline-none"
              type="button"
              onClick={() => onExpand(entry.seriesName)}
            >
              <div className="relative">
                <div className="absolute inset-0 translate-x-1 -translate-y-1 rounded-md border bg-muted" />
                <div className="relative aspect-[2/3] overflow-hidden rounded-md bg-muted shadow-sm ring-1 ring-black/5 transition group-hover:-translate-y-0.5 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">
                  <BookCover book={entry.books[0]} />
                  <span className="absolute right-1 bottom-1 rounded-full bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                    {say('cover-grid.span', { length: entry.books.length })}
                  </span>
                </div>
              </div>
              <span className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">
                {entry.seriesName}
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                {volumeRange(entry.books) ??
                  formatAuthors(entry.books[0].authors)}
              </span>
            </button>
            <RatingSummaryView className="mt-1" summary={entry.rating} />
          </li>
        ) : (
          <li
            className={cn(
              'group/item relative min-w-0',
              chosen([entry.book.id]),
            )}
            key={entry.book.id}
          >
            <SelectBox
              ids={[entry.book.id]}
              label={say('book-card.label', { title: entry.book.title })}
              selection={selection}
            />
            <BookLink
              book={entry.book}
              className="group block focus-visible:outline-none"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-md bg-muted shadow-sm ring-1 ring-black/5 transition group-hover:-translate-y-0.5 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">
                <BookCover book={entry.book} />
                {entry.book.temporaryLocation && (
                  <span className="absolute inset-x-1 bottom-1 truncate rounded bg-amber-100/95 px-1 py-0.5 text-[10px] font-medium text-amber-900">
                    {say('book-card.p-3', {
                      temporaryLocation: entry.book.temporaryLocation,
                    })}
                  </span>
                )}
              </div>
              <h3 className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">
                {entry.book.title}
              </h3>
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                {formatAuthors(entry.book.authors) || say('book-card.p')}
              </span>
            </BookLink>
            <RatingStars className="mt-1" rating={entry.book.rating} />
          </li>
        ),
      )}
    </ul>
  )
}
