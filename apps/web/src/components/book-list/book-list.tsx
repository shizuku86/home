import { useMemo, useState } from 'react'
import { BookBulkEditBar } from '#/components/book-bulk-edit/bulk-edit-bar'
import { BookBulkEditDialog } from '#/components/book-bulk-edit/bulk-edit-dialog'
import { BookDraw } from '#/components/book-draw'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { activeFilterCount, sharedView } from '#/lib/book-list/book-list-view'
import { filterAndSortBooks, filterBooks } from '#/lib/book-list/filter-books'
import { readingCandidates } from '#/lib/book-list/reading-draw'
import { groupBySeries } from '../../../../shared/series-groups'
import { newPurchaseTotal } from '#/lib/book-list/totals'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { fallbackListDefaults } from '../../../../shared/list-view'
import type { ListDefaults } from '../../../../shared/list-view'
import type { ListEntry } from '../../../../shared/series-groups'
import type { ListedBook } from '#/lib/library-cache'
import { BookEntries } from '#/components/book-list/book-entries'
import { describeConditions } from '#/components/book-list/describe-conditions'
import { FilterFields } from '#/components/book-list/filter-fields'
import { ListSummary } from '#/components/book-list/list-summary'
import { SearchBar } from '#/components/book-list/search-bar'
import { SelectionTools } from '#/components/book-list/selection-tools'
import { SharedShelf } from '#/components/book-list/shared-shelf'
import { ownerSorts } from '../../../../shared/book-sorts'
import { useBookSelection } from '#/components/book-list/use-book-selection'
import { useProgressiveReveal } from '#/components/book-list/use-progressive-reveal'
import { useSearchQuery } from '#/components/book-list/use-search-query'
import { ViewSettings } from '#/components/book-list/view-settings'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/** The library's books: searched, filtered, sorted and shown, and chosen for bulk changes. */
export function BookList({
  books,
  view: given,
  onViewChange,
  defaults,
  onSaveDefaults,
  shared = false,
}: {
  books: ListedBook[]
  view: BookListView
  onViewChange: (view: BookListView) => void
  /** How the list is shown where its address does not say. */
  defaults: ListDefaults
  /** Keeps the list as shown now as the user's defaults. */
  onSaveDefaults?: (defaults: ListDefaults) => Promise<void>
  /** Someone else's shelf: see `SharedShelf`. */
  shared?: boolean
}) {
  const view = useMemo(
    () => (shared ? sharedView(given) : given),
    [shared, given],
  )
  // What the address says, the user's defaults for the rest. A shelf has
  // no sort by the owner's copies, so such a default sorts as usual there.
  const current = useMemo<ListDefaults>(
    () => ({
      sort:
        view.sort ??
        (shared && ownerSorts.has(defaults.sort)
          ? fallbackListDefaults.sort
          : defaults.sort),
      group: view.group ?? defaults.group,
      layout: view.layout ?? defaults.layout,
    }),
    [view.sort, view.group, view.layout, defaults, shared],
  )
  const search = useSearchQuery(view, onViewChange)
  const query = search.query
  const effectiveView = useMemo(
    () => ({ ...view, q: query || undefined, sort: current.sort }),
    [view, query, current.sort],
  )
  const shown = useMemo(
    () => filterAndSortBooks(books, effectiveView),
    [books, effectiveView],
  )

  const layout = current.layout

  // The table is text only, so it shows every row; cards load in steps.
  const entries = useMemo<ListEntry<ListedBook>[]>(
    () =>
      current.group === 'series'
        ? groupBySeries(shown, view.series ?? [])
        : shown.map((book) => ({ kind: 'book', book })),
    [shown, current.group, view.series],
  )
  // Opens a collapsed series: the series filter shows just its volumes,
  // and clearing filters collapses it again.
  const expandSeries = (seriesName: string) =>
    onViewChange({
      ...view,
      series: [...new Set([...(view.series ?? []), seriesName])],
    })
  // The table is text only and shows every row; covers load in steps.
  const reveal = useProgressiveReveal(
    entries.length,
    layout !== 'table',
    JSON.stringify(effectiveView),
  )

  const {
    selected,
    selection,
    clear: clearSelection,
  } = useBookSelection(shared)
  const shownIds = useMemo(() => shown.map((book) => book.id), [shown])

  // Filters, the draw and the bulk change each open in their own window,
  // which closes only from its own 閉じる.
  const [dialog, setDialog] = useState<'filters' | 'pick' | 'bulk' | null>(null)
  const closeDialog = () => setDialog(null)

  const set = (patch: Partial<BookListView>) =>
    onViewChange({ ...view, ...patch })
  const filterCount = activeFilterCount(view)
  const conditions = describeConditions(view, query)
  const filtered = conditions.length > 0
  const clearFilters = () => {
    search.clear()
    onViewChange({
      sort: view.sort,
      layout: view.layout,
      group: view.group,
    })
  }
  const total = newPurchaseTotal(books)
  const shownTotal = filtered ? newPurchaseTotal(shown) : null
  const showUnpriced = () => {
    search.clear()
    onViewChange({
      sort: view.sort,
      layout: view.layout,
      group: view.group,
      condition: ['new'],
      price: ['unpriced'],
    })
  }

  return (
    <SharedShelf.Provider value={shared}>
      <SearchBar
        filterCount={filterCount}
        input={search.input}
        onFilters={() => setDialog('filters')}
      />

      <ViewSettings
        current={current}
        defaults={defaults}
        shared={shared}
        onChange={set}
        onSaveDefaults={
          onSaveDefaults &&
          (async (next) => {
            await onSaveDefaults(next)
            // Now the defaults: the address need not say them any more.
            onViewChange({
              ...view,
              sort: undefined,
              group: undefined,
              layout: undefined,
            })
          })
        }
      />

      <ListSummary
        bookCount={books.length}
        conditions={conditions}
        entryCount={entries.length}
        grouped={current.group === 'series'}
        shared={shared}
        shownCount={shown.length}
        shownTotal={shownTotal}
        total={total}
        onClear={clearFilters}
        onShowUnpriced={showUnpriced}
      />

      {!shared && (
        <SelectionTools
          selection={selection}
          shownIds={shownIds}
          onClear={clearSelection}
          onPick={() => setDialog('pick')}
        />
      )}

      {shown.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          {say('book-list.div')}
        </div>
      ) : (
        <BookEntries
          entries={entries}
          layout={layout}
          reveal={reveal}
          selection={selection}
          sort={current.sort}
          onExpand={expandSeries}
        />
      )}
      {selection.any && !shared && (
        <>
          {/* Room for the bar, so it never hides the last books. */}
          <div aria-hidden="true" className="h-24" />
          <BookBulkEditBar
            count={selected.size}
            onEdit={() => setDialog('bulk')}
          />
        </>
      )}

      <Dialog
        className="sm:max-w-3xl"
        description={say('book-list.description')}
        footer={
          <>
            <Button
              className="mr-auto"
              disabled={filterCount === 0}
              type="button"
              variant="ghost"
              onClick={() =>
                onViewChange({
                  q: view.q,
                  sort: view.sort,
                  layout: view.layout,
                  group: view.group,
                })
              }
            >
              {say('book-list.button')}
            </Button>
            <Button type="button" onClick={closeDialog}>
              {say('series-card.span', { length: shown.length })}
            </Button>
          </>
        }
        open={dialog === 'filters'}
        title={say('search-bar.button')}
        onClose={closeDialog}
      >
        <FilterFields
          books={books}
          shared={shared}
          view={view}
          onChange={set}
        />
      </Dialog>
      <Dialog
        description={say('book-list.description-2')}
        open={dialog === 'pick'}
        title={say('selection-tools.button-2')}
        onClose={closeDialog}
      >
        <BookDraw
          candidates={readingCandidates(
            // Every filter applies except reading status: only 積読 and
            // 読書中 can be picked.
            filterBooks(books, { ...effectiveView, status: undefined }),
          )}
        />
      </Dialog>
      {!shared && (
        <BookBulkEditDialog
          books={books}
          open={dialog === 'bulk'}
          selectedIds={selected}
          onClose={closeDialog}
        />
      )}
    </SharedShelf.Provider>
  )
}
