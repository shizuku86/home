import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Dices,
  Images,
  LayoutGrid,
  ListFilter,
  Search,
  Table2,
} from 'lucide-react'
import { BookBulkEditBar } from '#/components/book-bulk-edit/bulk-edit-bar'
import { BookBulkEditDialog } from '#/components/book-bulk-edit/bulk-edit-dialog'
import { BookDraw } from '#/components/book-draw'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { readStored, writeStored } from '#/lib/stored'
import { cn } from '#/lib/utils'
import { activeFilterCount, sharedView } from '#/lib/book-list/book-list-view'
import { filterAndSortBooks, filterBooks } from '#/lib/book-list/filter-books'
import { bookSorts, defaultSort } from '#/lib/book-list/options'
import { readingCandidates } from '#/lib/book-list/reading-draw'
import { groupBySeries } from '#/lib/book-list/series-groups'
import { newPurchaseTotal } from '#/lib/book-list/totals'
import type { BookListView } from '#/lib/book-list/book-list-view'
import type { BookLayout, BookSort } from '#/lib/book-list/options'
import type { ListEntry } from '#/lib/book-list/series-groups'
import type { ListedBook } from '#/lib/library-cache'
import { BookCard } from '#/components/book-list/book-card'
import { BookTable } from '#/components/book-list/book-table'
import { CoverGrid } from '#/components/book-list/cover-grid'
import { describeConditions } from '#/components/book-list/describe-conditions'
import { FilterFields } from '#/components/book-list/filter-fields'
import type { Selection } from '#/components/book-list/selection'
import { SeriesCard } from '#/components/book-list/series-card'
import { SharedShelf, ownerSorts } from '#/components/book-list/shared-shelf'

/** Cards rendered per step; more appear as the end of the list comes into view. */
export const pageSize = 30

const yen = new Intl.NumberFormat('ja-JP')

export function BookList({
  books,
  view: given,
  onViewChange,
  shared = false,
}: {
  books: ListedBook[]
  view: BookListView
  onViewChange: (view: BookListView) => void
  /** Someone else's shelf: see `SharedShelf`. */
  shared?: boolean
}) {
  const view = useMemo(
    () => (shared ? sharedView(given) : given),
    [shared, given],
  )
  // The search box keeps its own text. Writing every keystroke to the URL
  // re-rendered the field with a stale value mid-composition, so Japanese
  // input doubled. The URL follows once typing pauses and conversion ends.
  const [query, setQuery] = useState(view.q ?? '')
  const composing = useRef(false)
  const pushedQuery = useRef(view.q ?? '')
  const latestView = useRef(view)
  latestView.current = view
  const latestOnViewChange = useRef(onViewChange)
  latestOnViewChange.current = onViewChange
  // Bumped when conversion ends, so the URL update runs even if the text
  // did not change after the last keystroke.
  const [composeEnded, setComposeEnded] = useState(0)
  useEffect(() => {
    // Changed from outside (clearing filters, back/forward): show it.
    const next = view.q ?? ''
    if (next !== pushedQuery.current) {
      pushedQuery.current = next
      setQuery(next)
    }
  }, [view.q])
  useEffect(() => {
    if (composing.current || query === pushedQuery.current) return
    const timer = setTimeout(() => {
      pushedQuery.current = query
      latestOnViewChange.current({
        ...latestView.current,
        q: query || undefined,
      })
    }, 300)
    return () => clearTimeout(timer)
  }, [query, composeEnded])
  const effectiveView = useMemo(
    () => ({ ...view, q: query || undefined }),
    [view, query],
  )
  const shown = useMemo(
    () => filterAndSortBooks(books, effectiveView),
    [books, effectiveView],
  )

  // Covers first, on phones too; the table and cards are a tap away.
  const layout: BookLayout = view.layout ?? 'cover'

  const [visible, setVisible] = useState(pageSize)
  const sentinel = useRef<HTMLDivElement>(null)
  const viewKey = JSON.stringify(effectiveView)
  // A new filter or sort starts again from the top of the results.
  useEffect(() => setVisible(pageSize), [viewKey])
  // The table is text only, so it shows every row; cards load in steps.
  const entries = useMemo<ListEntry[]>(
    () =>
      view.grouped
        ? groupBySeries(shown, view.series ?? [])
        : shown.map((book) => ({ kind: 'book', book })),
    [shown, view.grouped, view.series],
  )
  // Opens a collapsed series: the series filter shows just its volumes,
  // and clearing filters collapses it again.
  const expandSeries = (seriesName: string) =>
    onViewChange({
      ...view,
      series: [...new Set([...(view.series ?? []), seriesName])],
    })
  // The table is text only and shows every row; covers load in steps.
  const hasMore = layout !== 'table' && visible < entries.length
  useEffect(() => {
    const target = sentinel.current
    if (!target || !hasMore || typeof IntersectionObserver === 'undefined')
      return
    const observer = new IntersectionObserver(
      (observed) => {
        if (observed.some((item) => item.isIntersecting))
          setVisible((count) => count + pageSize)
      },
      { rootMargin: '600px 0px' },
    )
    observer.observe(target)
    return () => observer.disconnect()
    // Kept while more remain: a fresh observer reports the sentinel as
    // intersecting at once, which would reveal page after page in a burst.
  }, [hasMore])

  // Books chosen for a bulk change. Every book carries its own check box,
  // so there is no mode to enter or leave.
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  // The choice survives a trip to another page in the same tab.
  const selectionRestored = useRef(false)
  useEffect(() => {
    if (shared) return
    const saved = readStored<string[]>('session', 'selection')
    if (saved?.length) setSelected(new Set(saved))
    selectionRestored.current = true
  }, [shared])
  useEffect(() => {
    if (selectionRestored.current && !shared)
      writeStored(
        'session',
        'selection',
        selected.size ? [...selected] : undefined,
      )
  }, [selected, shared])
  const selection: Selection = {
    any: selected.size > 0,
    state: (ids) => {
      const count = ids.filter((id) => selected.has(id)).length
      return count === 0 ? 'none' : count === ids.length ? 'all' : 'some'
    },
    toggle: (ids) =>
      setSelected((current) => {
        const next = new Set(current)
        const all = ids.every((id) => current.has(id))
        for (const id of ids) {
          if (all) next.delete(id)
          else next.add(id)
        }
        return next
      }),
  }
  const shownIds = useMemo(() => shown.map((book) => book.id), [shown])
  const shownState = selection.state(shownIds)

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
    pushedQuery.current = ''
    setQuery('')
    onViewChange({
      sort: view.sort,
      layout: view.layout,
      grouped: view.grouped,
    })
  }
  const total = newPurchaseTotal(books)
  const shownTotal = filtered ? newPurchaseTotal(shown) : null
  const showUnpriced = () => {
    pushedQuery.current = ''
    setQuery('')
    onViewChange({
      sort: view.sort,
      layout: view.layout,
      grouped: view.grouped,
      condition: ['new'],
      price: ['unpriced'],
    })
  }

  return (
    <SharedShelf.Provider value={shared}>
      <div className="mt-4 flex flex-wrap gap-2" role="search">
        <label className="relative block min-w-0 flex-[1_1_16rem]">
          <span className="sr-only">蔵書を検索</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className={`${inputClassName} pl-9`}
            type="search"
            placeholder="題名・著者・シリーズ・タグ"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onCompositionStart={() => {
              composing.current = true
            }}
            onCompositionEnd={(event) => {
              composing.current = false
              setQuery(event.currentTarget.value)
              setComposeEnded((count) => count + 1)
            }}
          />
        </label>
        <Button
          aria-haspopup="dialog"
          className="h-auto min-h-10"
          variant="outline"
          onClick={() => setDialog('filters')}
        >
          <ListFilter /> 絞り込み
          {filterCount > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
              {filterCount}
            </span>
          )}
        </Button>
      </div>

      <div
        aria-label="表示の設定"
        // On phones the names line up in one column; wider screens use a row.
        className="mt-3 grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-5"
        role="group"
      >
        <div className="contents sm:flex sm:items-center sm:gap-2">
          <span
            aria-hidden="true"
            className="shrink-0 text-xs font-medium text-muted-foreground"
          >
            並び順
          </span>
          <select
            aria-label="並び順"
            className={`${inputClassName} h-9 w-auto max-w-full min-w-0 justify-self-start`}
            value={view.sort ?? defaultSort}
            onChange={(event) =>
              set({
                sort:
                  event.target.value === defaultSort
                    ? undefined
                    : (event.target.value as BookSort),
              })
            }
          >
            {Object.entries(bookSorts)
              .filter(([sort]) => !shared || !ownerSorts.has(sort as BookSort))
              .map(([sort, label]) => (
                <option key={sort} value={sort}>
                  {label}
                </option>
              ))}
          </select>
        </div>
        <SegmentedControl
          className="contents sm:flex"
          label="まとめ方"
          options={[
            { value: 'book', label: '1冊ずつ' },
            { value: 'series', label: 'シリーズごと' },
          ]}
          value={view.grouped ? 'series' : 'book'}
          onChange={(value) =>
            set({ grouped: value === 'series' || undefined })
          }
        />
        <SegmentedControl
          className="contents sm:flex"
          label="表示"
          options={[
            { value: 'cover', label: '書影', icon: <Images /> },
            { value: 'card', label: 'カード', icon: <LayoutGrid /> },
            { value: 'table', label: '表', icon: <Table2 /> },
          ]}
          value={layout}
          onChange={(value) => set({ layout: value })}
        />
      </div>

      <section
        aria-label="一覧の概要"
        className="mt-4 rounded-xl bg-muted/50 px-4 py-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-sm font-medium" role="status">
            {filtered
              ? `${books.length}冊中 ${shown.length}冊が該当`
              : `全${books.length}冊`}
            {view.grouped && entries.length < shown.length && (
              <span className="font-normal text-muted-foreground">
                （シリーズをまとめて{entries.length}件）
              </span>
            )}
          </p>
          {/* Kept in place while hidden, so a second press finds nothing. */}
          <button
            className={cn(
              'text-xs underline underline-offset-4',
              !filtered && 'invisible',
            )}
            type="button"
            onClick={clearFilters}
          >
            条件をすべて解除
          </button>
        </div>
        {filtered && (
          <p
            className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]"
            data-testid="filter-conditions"
          >
            絞り込み中：{conditions.join('　')}
          </p>
        )}
        {!shared && (
          <p
            className="mt-1 text-xs text-muted-foreground"
            data-testid="purchase-total"
          >
            新品で買った本の合計{' '}
            <span className="font-semibold text-foreground tabular-nums">
              {yen.format(total.total)}円
            </span>
            （{total.copies}冊）
            {shownTotal && (
              <>
                ・該当分{' '}
                <span className="font-semibold text-foreground tabular-nums">
                  {yen.format(shownTotal.total)}円
                </span>
                （{shownTotal.copies}冊）
              </>
            )}
            {total.unknown > 0 && `・価格不明の${total.unknown}冊は含みません`}
            {total.unpriced > 0 && (
              <button
                className="ml-2 underline underline-offset-4"
                type="button"
                onClick={showUnpriced}
              >
                価格が未入力の新品{total.unpriced}冊を表示
              </button>
            )}
          </p>
        )}
      </section>

      {!shared && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="inline-flex min-h-9 items-center gap-2 text-sm">
              <input
                checked={shownState === 'all'}
                className="size-4 accent-primary"
                disabled={shownIds.length === 0}
                ref={(input) => {
                  if (input) input.indeterminate = shownState === 'some'
                }}
                type="checkbox"
                onChange={() => selection.toggle(shownIds)}
              />
              表示中の{shownIds.length}冊をすべて選択
            </label>
            <Button
              disabled={!selection.any}
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
            >
              選択を解除
            </Button>
          </div>
          <Button
            aria-haspopup="dialog"
            size="sm"
            variant="outline"
            onClick={() => setDialog('pick')}
          >
            <Dices /> 読む本を選ぶ
          </Button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          条件に合う本がありません。
        </div>
      ) : layout === 'table' ? (
        <BookTable
          entries={entries}
          selection={selection}
          sort={view.sort}
          onExpand={expandSeries}
        />
      ) : layout === 'cover' ? (
        <CoverGrid
          entries={entries.slice(0, visible)}
          selection={selection}
          onExpand={expandSeries}
        />
      ) : (
        <div
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          data-testid="book-list"
        >
          {entries
            .slice(0, visible)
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
      {hasMore && (
        <div className="mt-6 text-center" ref={sentinel}>
          <Button
            variant="outline"
            onClick={() => setVisible((count) => count + pageSize)}
          >
            さらに表示（残り{entries.length - visible}件）
          </Button>
        </div>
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
        description="選んだ条件はすぐに一覧へ反映されます。"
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
                  grouped: view.grouped,
                })
              }
            >
              絞り込みを解除
            </Button>
            <Button type="button" onClick={closeDialog}>
              {shown.length}冊を表示
            </Button>
          </>
        }
        open={dialog === 'filters'}
        title="絞り込み"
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
        description="絞り込みの条件（読書状況を除く）に合う本から選びます。"
        open={dialog === 'pick'}
        title="読む本を選ぶ"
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
