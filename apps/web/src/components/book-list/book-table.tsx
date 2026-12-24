import { useNavigate } from '@tanstack/react-router'
import { useRef } from 'react'
import { encodeBookId } from '../../../../shared/book-url-id'
import { cn } from '#/lib/utils'
import { tableColumns } from '#/lib/book-list/table-columns'
import type { BookSort } from '../../../../shared/book-sorts'
import type { ListEntry } from '../../../../shared/series-groups'
import type { ListedBook } from '#/lib/library-cache'
import { BookLink } from '#/components/book-list/book-link'
import { columnSpecs } from '#/components/book-list/column-specs'
import { FloatingScrollbar } from '#/components/book-list/floating-scrollbar'
import type { Selection } from '#/components/book-list/selection'
import { useShared, ownerColumns } from '#/components/book-list/shared-shelf'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/**
 * Spreadsheet-like rows: no covers, one line per book or series. The column
 * the list is sorted by comes first (評価 when sorting by rating), so a
 * phone shows it beside the title. On wide screens the table scrolls in its
 * own frame with a sticky header, and a copy of its horizontal scrollbar
 * stays at the bottom of the screen. On phones the frame only scrolls
 * sideways, so an up-and-down swipe always moves the page and the table does
 * not drift diagonally; it also stops at its edges instead of stretching.
 */
export function BookTable({
  entries,
  selection,
  sort,
  onExpand,
}: {
  entries: ListEntry<ListedBook>[]
  selection: Selection
  sort: BookSort | undefined
  onExpand: (seriesName: string) => void
}) {
  // The first cell holds the row's check box; the rest of the row opens it.
  const shared = useShared()
  const checkCell = (ids: string[], label: string) => {
    const state = selection.state(ids)
    if (shared) return null
    return (
      <td
        className="w-10 cursor-default px-3 py-2"
        onClick={(event) => event.stopPropagation()}
      >
        <input
          aria-label={label}
          checked={state === 'all'}
          className="size-4 accent-primary"
          ref={(input) => {
            if (input) input.indeterminate = state === 'some'
          }}
          type="checkbox"
          onChange={() => selection.toggle(ids)}
          onClick={(event) => event.stopPropagation()}
        />
      </td>
    )
  }
  const navigate = useNavigate()
  const frame = useRef<HTMLDivElement>(null)
  const columns = tableColumns(sort).filter(
    (column) => !shared || !ownerColumns.has(column),
  )
  const open = (book: ListedBook) => {
    if (shared) return
    void navigate({
      to: '/old/library/$bookId',
      params: { bookId: encodeBookId(book.id) },
    })
  }
  const titleClass = 'max-w-48 truncate px-3 py-2 font-medium sm:max-w-72'
  return (
    <div className="mt-4">
      <div
        className="overflow-x-auto overscroll-x-none rounded-xl border sm:max-h-[calc(100dvh-9rem)] sm:overflow-y-auto"
        data-testid="book-table-frame"
        ref={frame}
      >
        <table
          className="w-full min-w-[56rem] text-left text-sm"
          data-testid="book-table"
        >
          <thead className="bg-muted text-xs text-muted-foreground sm:sticky sm:top-0 sm:z-10">
            <tr>
              {!shared && (
                <th className="w-10 px-3 py-2" scope="col">
                  <span className="sr-only">{say('book-table.span')}</span>
                </th>
              )}
              {columns.map((column) => (
                <th
                  className="px-3 py-2 font-medium whitespace-nowrap"
                  key={column}
                  scope="col"
                >
                  {column === 'title'
                    ? say('book-table.th')
                    : columnSpecs[column].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              if (entry.kind === 'series') {
                return (
                  <tr
                    className="cursor-pointer border-t bg-muted/20 hover:bg-muted/40"
                    data-testid="series-row"
                    key={`series:${entry.seriesName}`}
                    onClick={() => onExpand(entry.seriesName)}
                  >
                    {checkCell(
                      entry.books.map((book) => book.id),
                      say('book-table.check-cell', {
                        seriesName: entry.seriesName,
                        length: entry.books.length,
                      }),
                    )}
                    {columns.map((column) =>
                      column === 'title' ? (
                        <td className={titleClass} key={column}>
                          <button
                            className="text-left hover:underline"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              onExpand(entry.seriesName)
                            }}
                          >
                            {say('book-table.button', {
                              seriesName: entry.seriesName,
                              length: entry.books.length,
                            })}
                          </button>
                        </td>
                      ) : (
                        <td
                          className={columnSpecs[column].className}
                          key={column}
                        >
                          {columnSpecs[column].series(entry)}
                        </td>
                      ),
                    )}
                  </tr>
                )
              }
              const { book } = entry
              return (
                <tr
                  key={book.id}
                  className={cn(
                    'border-t hover:bg-muted/40',
                    !shared && 'cursor-pointer',
                    selection.state([book.id]) === 'all' && 'bg-primary/5',
                  )}
                  onClick={() => open(book)}
                >
                  {checkCell(
                    [book.id],
                    say('book-card.label', { title: book.title }),
                  )}
                  {columns.map((column) =>
                    column === 'title' ? (
                      <td className={titleClass} key={column}>
                        <BookLink
                          book={book}
                          className={shared ? undefined : 'hover:underline'}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {book.title}
                        </BookLink>
                      </td>
                    ) : (
                      <td
                        className={columnSpecs[column].className}
                        key={column}
                      >
                        {columnSpecs[column].book(book)}
                      </td>
                    ),
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <FloatingScrollbar frame={frame} />
    </div>
  )
}
