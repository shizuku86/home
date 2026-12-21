import type { ListedBook } from '#/lib/library-cache'
import { Button } from '#/components/ui/button'
import type { BookLayout } from '../../../../shared/list-view'
import type { BookSort } from '../../../../shared/book-order'
import type { ListEntry } from '../../../../shared/series-groups'
import { BookCard } from './book-card'
import { BookTable } from './book-table'
import { CoverGrid } from './cover-grid'
import type { Selection } from './selection'
import { SeriesCard } from './series-card'
import type { useProgressiveReveal } from './use-progressive-reveal'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/** The books (or series) in the chosen layout, a page at a time. */
export function BookEntries({
  entries,
  layout,
  sort,
  selection,
  reveal,
  onExpand: expandSeries,
}: {
  entries: ListEntry<ListedBook>[]
  layout: BookLayout
  sort: BookSort | undefined
  selection: Selection
  reveal: ReturnType<typeof useProgressiveReveal>
  /** Opens a collapsed series. */
  onExpand: (seriesName: string) => void
}) {
  return (
    <>
      {layout === 'table' ? (
        <BookTable
          entries={entries}
          selection={selection}
          sort={sort}
          onExpand={expandSeries}
        />
      ) : layout === 'cover' ? (
        <CoverGrid
          entries={entries.slice(0, reveal.visible)}
          selection={selection}
          onExpand={expandSeries}
        />
      ) : (
        <div
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          data-testid="book-list"
        >
          {entries
            .slice(0, reveal.visible)
            .map((entry) =>
              entry.kind === 'series' ? (
                <SeriesCard
                  group={entry}
                  key={`series:${entry.seriesName}`}
                  selection={selection}
                  onExpand={expandSeries}
                />
              ) : (
                <BookCard
                  book={entry.book}
                  key={entry.book.id}
                  selection={selection}
                />
              ),
            )}
        </div>
      )}
      {reveal.hasMore && (
        <div className="mt-6 text-center" ref={reveal.sentinel}>
          <Button variant="outline" onClick={reveal.showMore}>
            {say('book-entries.button', {
              value: entries.length - reveal.visible,
            })}
          </Button>
        </div>
      )}
    </>
  )
}
