import { Link, useNavigate } from '@tanstack/react-router'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Dices,
  ExternalLink,
  Images,
  LayoutGrid,
  ListFilter,
  Search,
  Table2,
} from 'lucide-react'

import { encodeBookId } from '../../../shared/book-url-id'
import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../shared/book-classification'

import { formatAuthors } from '#/components/author-input'
import {
  BookBulkEditBar,
  BookBulkEditDialog,
} from '#/components/book-bulk-edit'
import { BookCover } from '#/components/book-cover'
import { BookDraw } from '#/components/book-draw'
import {
  ReadingStatusBadge,
  formatGenres,
} from '#/components/book-classification-inputs'
import { inputClassName } from '#/components/auth-card'
import {
  RatingStars,
  RatingSummaryView,
  parseRatingInput,
} from '#/components/rating'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { readStored, writeStored } from '#/lib/stored'
import { cn } from '#/lib/utils'
import {
  acquisitionConditionLabels,
  acquisitionConditions,
  activeFilterCount,
  bookLocations,
  bookSorts,
  defaultSort,
  filterAndSortBooks,
  filterBooks,
  newPurchaseTotal,
  sharedView,
  groupBySeries,
  priceStates,
  coverStates,
  amazonLinkStates,
  readingCandidates,
  statusCounts,
  tableColumns,
  volumeRange,
} from '#/lib/book-list'
import type { AmazonLinkState } from '../../../shared/book-metadata'
import type {
  AcquisitionCondition,
  BookLayout,
  BookListView,
  BookSort,
  ListEntry,
  PriceState,
  CoverState,
  SeriesGroup,
  TableColumn,
} from '#/lib/book-list'
import type { Book } from '#/lib/library-cache'

/**
 * Someone else's shelf (docs/e2ee-design.md 4.9): the same list to search,
 * filter and sort, but nothing to choose, edit or open, and none of the
 * owner-only parts (places, prices, copies). The books come from the
 * shelf, so they hold nothing private to begin with.
 */
const SharedShelf = createContext(false)
const useShared = () => useContext(SharedShelf)

/** Owner-only columns, sorts and filters, left out of a shared shelf. */
const ownerColumns = new Set<TableColumn>(['location', 'copies', 'updated'])
const ownerSorts = new Set<BookSort>(['updated'])

/** The book's title, opening it in the owner's library; plain text on a shelf. */
function BookLink({
  book,
  className,
  children,
  onClick,
}: {
  book: Book
  className?: string
  children: React.ReactNode
  onClick?: (event: React.MouseEvent) => void
}) {
  if (useShared()) return <span className={className}>{children}</span>
  return (
    <Link
      className={className}
      to="/library/$bookId"
      params={{ bookId: encodeBookId(book.id) }}
      onClick={onClick}
    >
      {children}
    </Link>
  )
}

/** Cards rendered per step; more appear as the end of the list comes into view. */
export const pageSize = 30

const yen = new Intl.NumberFormat('ja-JP')

export function BookList({
  books,
  view: given,
  onViewChange,
  shared = false,
}: {
  books: Book[]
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

/** The filters in words: `読書状況：積読・読書中`, one entry per kind. */
function describeConditions(view: BookListView, query: string) {
  const parts: string[] = []
  const add = (name: string, values: readonly string[] | undefined) => {
    if (values?.length) parts.push(`${name}「${values.join('、')}」`)
  }
  const words = query.trim()
  if (words) parts.push(`検索「${words}」`)
  add(
    '読書状況',
    view.status?.map((status) => readingStatusLabels[status]),
  )
  add(
    'ジャンル',
    view.genre?.map((genre) => bookGenreLabels[genre]),
  )
  add('置き場所', [
    ...(view.location ?? []),
    ...(view.unplaced ? ['未設定'] : []),
  ])
  add('シリーズ', view.series)
  add('レーベル', view.label)
  add('出版社', view.publisher)
  add('著者', view.author)
  if (view.ratingMin != null || view.ratingMax != null || view.unrated) {
    const range =
      view.ratingMin != null || view.ratingMax != null
        ? `${view.ratingMin?.toFixed(1) ?? ''}〜${view.ratingMax?.toFixed(1) ?? ''}`
        : null
    add(
      '評価',
      [range, view.unrated ? '未評価' : null].filter(
        (value): value is string => !!value,
      ),
    )
  }
  add(
    '購入時の状態',
    view.condition?.map((condition) => acquisitionConditionLabels[condition]),
  )
  add(
    '購入価格',
    view.price?.map((price) => priceStates[price]),
  )
  add(
    '書影',
    view.cover?.map((cover) => coverStates[cover]),
  )
  add(
    'Amazon販売ページ',
    view.amazon?.map((state) => amazonLinkStates[state]),
  )
  return parts
}

/** Which of the given books are chosen, and how to flip them together. */
interface Selection {
  /** Whether any book is chosen; check boxes then stay in sight. */
  any: boolean
  state: (ids: string[]) => 'all' | 'some' | 'none'
  toggle: (ids: string[]) => void
}

/**
 * The check box in the corner of a cover or card. It is its own target:
 * the rest of the cover still opens the book. On screens with a mouse it
 * shows on hover until something is chosen; touch screens always show it.
 */
function SelectBox({
  selection,
  ids,
  label,
}: {
  selection: Selection
  ids: string[]
  label: string
}) {
  const state = selection.state(ids)
  if (useShared()) return null
  return (
    <label
      className={cn(
        'absolute top-1.5 left-1.5 z-20 flex size-8 cursor-pointer items-center justify-center rounded-md bg-background/90 shadow-sm ring-1 ring-black/10 transition-opacity',
        !selection.any &&
          'opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100',
      )}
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
      />
    </label>
  )
}

function CheckGroup({
  legend,
  options,
  selected,
  onChange,
  children,
}: {
  legend: string
  options: { value: string; label: string }[]
  selected: readonly string[]
  onChange: (values: string[]) => void
  children?: React.ReactNode
}) {
  const toggle = (value: string, checked: boolean) =>
    onChange(
      checked
        ? [...selected, value]
        : selected.filter((item) => item !== value),
    )
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium text-muted-foreground">
        {legend}
      </legend>
      {children}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
        {options.map((option) => (
          <label
            className="inline-flex min-h-8 items-center gap-2 text-sm"
            key={option.value}
          >
            <input
              checked={selected.includes(option.value)}
              className="size-4 accent-current"
              type="checkbox"
              onChange={(event) => toggle(option.value, event.target.checked)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const noLocation = '\u0000none'

function FilterFields({
  books,
  view,
  shared,
  onChange,
}: {
  books: Book[]
  view: BookListView
  shared: boolean
  onChange: (patch: Partial<BookListView>) => void
}) {
  const seriesFilterId = useId()
  const [seriesQuery, setSeriesQuery] = useState('')
  const locations = useMemo(
    () =>
      [...new Set(books.flatMap(bookLocations))].sort((a, b) =>
        a.localeCompare(b, 'ja'),
      ),
    [books],
  )
  const series = useMemo(() => {
    const counts = new Map<string, number>()
    for (const book of books)
      if (book.seriesName)
        counts.set(book.seriesName, (counts.get(book.seriesName) ?? 0) + 1)
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'ja'))
  }, [books])
  const labels = useMemo(
    () => countBy(books.map((book) => book.label)),
    [books],
  )
  const publishers = useMemo(
    () => countBy(books.map((book) => book.publisher)),
    [books],
  )
  const authors = useMemo(
    () =>
      countBy(
        books.flatMap((book) => [
          ...new Set(book.authors.map((author) => author.name)),
        ]),
      ),
    [books],
  )
  const seriesWords = seriesQuery.normalize('NFKC').toLowerCase().trim()
  const selectedSeries = view.series ?? []
  const listedSeries = series.filter(
    ([name]) =>
      selectedSeries.includes(name) ||
      !seriesWords ||
      name.normalize('NFKC').toLowerCase().includes(seriesWords),
  )
  const empty = <T,>(values: T[]) => (values.length ? values : undefined)

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <CheckGroup
          legend="読書状況"
          options={readingStatuses.map((value) => ({
            value,
            label: readingStatusLabels[value],
          }))}
          selected={view.status ?? []}
          onChange={(values) =>
            onChange({
              status: empty(values as (typeof readingStatuses)[number][]),
            })
          }
        />
        <CheckGroup
          legend="ジャンル"
          options={bookGenres.map((value) => ({
            value,
            label: bookGenreLabels[value],
          }))}
          selected={view.genre ?? []}
          onChange={(values) =>
            onChange({ genre: empty(values as (typeof bookGenres)[number][]) })
          }
        />
        {!shared && (
          <CheckGroup
            legend="置き場所"
            options={[
              ...locations.map((value) => ({ value, label: value })),
              { value: noLocation, label: '場所が未設定' },
            ]}
            selected={[
              ...(view.location ?? []),
              ...(view.unplaced ? [noLocation] : []),
            ]}
            onChange={(values) =>
              onChange({
                location: empty(values.filter((value) => value !== noLocation)),
                unplaced: values.includes(noLocation) || undefined,
              })
            }
          />
        )}
        <CheckGroup
          legend="シリーズ"
          options={listedSeries.map(([value, count]) => ({
            value,
            label: `${value}（${count}）`,
          }))}
          selected={selectedSeries}
          onChange={(values) => onChange({ series: empty(values) })}
        >
          <label className="mt-2 block" htmlFor={seriesFilterId}>
            <span className="sr-only">シリーズを探す</span>
            <input
              className={inputClassName}
              id={seriesFilterId}
              placeholder="シリーズを探す"
              type="search"
              value={seriesQuery}
              onChange={(event) => setSeriesQuery(event.target.value)}
            />
          </label>
        </CheckGroup>
        <SearchableCheckGroup
          legend="レーベル"
          counts={labels}
          selected={view.label ?? []}
          onChange={(values) => onChange({ label: empty(values) })}
        />
        <SearchableCheckGroup
          legend="出版社"
          counts={publishers}
          selected={view.publisher ?? []}
          onChange={(values) => onChange({ publisher: empty(values) })}
        />
        <SearchableCheckGroup
          legend="著者"
          counts={authors}
          selected={view.author ?? []}
          onChange={(values) => onChange({ author: empty(values) })}
        />
        <RatingFilter view={view} onChange={onChange} />
        {!shared && (
          <>
            <CheckGroup
              legend="購入時の状態"
              options={acquisitionConditions.map((value) => ({
                value,
                label: acquisitionConditionLabels[value],
              }))}
              selected={view.condition ?? []}
              onChange={(values) =>
                onChange({ condition: empty(values as AcquisitionCondition[]) })
              }
            />
            <CheckGroup
              legend="購入価格"
              options={Object.entries(priceStates).map(([value, label]) => ({
                value,
                label,
              }))}
              selected={view.price ?? []}
              onChange={(values) =>
                onChange({ price: empty(values as PriceState[]) })
              }
            />
            <CheckGroup
              legend="Amazon販売ページ"
              options={Object.entries(amazonLinkStates).map(
                ([value, label]) => ({
                  value,
                  label,
                }),
              )}
              selected={view.amazon ?? []}
              onChange={(values) =>
                onChange({ amazon: empty(values as AmazonLinkState[]) })
              }
            />
            <CheckGroup
              legend="書影"
              options={Object.entries(coverStates).map(([value, label]) => ({
                value,
                label,
              }))}
              selected={view.cover ?? []}
              onChange={(values) =>
                onChange({ cover: empty(values as CoverState[]) })
              }
            />
          </>
        )}
      </div>
      {!shared && (
        <p className="mt-4 text-xs text-muted-foreground">
          「購入時の状態」と「購入価格」は1冊ずつ見ます。「新品」と「未入力」を選ぶと、新品で価格が未入力の本が出ます。
          「書影」で「要確認」と「なし」を選ぶと、表紙画像を見直したい本が出ます。「Amazon販売ページ」の「別の商品」は、ISBNとは別の商品（Kindle版など）のページにつながっている本です。Amazonの書影と、本の詳細で「良い書影」にしたものが「良い書影」です。
        </p>
      )}
    </>
  )
}

/** How many times each name appears, in Japanese order. */
function countBy(names: (string | null | undefined)[]) {
  const counts = new Map<string, number>()
  for (const name of names)
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'ja'))
}

/**
 * Check boxes for many names (publishers, authors): a search box narrows the
 * list, and the most common names show first until the list is opened.
 */
function SearchableCheckGroup({
  legend,
  counts,
  selected,
  onChange,
}: {
  legend: string
  counts: [string, number][]
  selected: string[]
  onChange: (values: string[]) => void
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const words = query.normalize('NFKC').toLowerCase().trim()
  const matching = counts.filter(
    ([name]) =>
      selected.includes(name) ||
      !words ||
      name.normalize('NFKC').toLowerCase().includes(words),
  )
  const limit = 12
  // Without a search, the most common names, plus any already chosen.
  const top = new Set(
    [...matching]
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([name]) => name),
  )
  const listed =
    all || words || matching.length <= limit
      ? matching
      : matching.filter(([name]) => top.has(name) || selected.includes(name))
  return (
    <CheckGroup
      legend={legend}
      options={listed.map(([value, count]) => ({
        value,
        label: `${value}（${count}）`,
      }))}
      selected={selected}
      onChange={onChange}
    >
      <label className="mt-2 block" htmlFor={id}>
        <span className="sr-only">{legend}を探す</span>
        <input
          className={inputClassName}
          id={id}
          placeholder={`${legend}を探す`}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {listed.length < matching.length && (
        <button
          className="mt-2 text-xs underline underline-offset-4"
          type="button"
          onClick={() => setAll(true)}
        >
          ほかの{matching.length - listed.length}件も表示
        </button>
      )}
    </CheckGroup>
  )
}

/** A score range (each end optional) and whether to keep unrated books. */
function RatingFilter({
  view,
  onChange,
}: {
  view: BookListView
  onChange: (patch: Partial<BookListView>) => void
}) {
  const id = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium text-muted-foreground">
        評価
      </legend>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <RatingBound
          id={`${id}-min`}
          label="最低"
          placeholder="1.0"
          value={view.ratingMin}
          onChange={(ratingMin) => onChange({ ratingMin })}
        />
        <span aria-hidden="true">〜</span>
        <RatingBound
          id={`${id}-max`}
          label="最高"
          placeholder="5.0"
          value={view.ratingMax}
          onChange={(ratingMax) => onChange({ ratingMax })}
        />
      </div>
      <label className="mt-2 inline-flex min-h-8 items-center gap-2 text-sm">
        <input
          checked={!!view.unrated}
          className="size-4 accent-current"
          type="checkbox"
          onChange={(event) =>
            onChange({ unrated: event.target.checked || undefined })
          }
        />
        未評価の本
      </label>
    </fieldset>
  )
}

/** One end of the score range; applied once the text is a valid score. */
function RatingBound({
  id,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  value: number | undefined
  onChange: (value: number | undefined) => void
}) {
  const [text, setText] = useState(value == null ? '' : value.toFixed(1))
  // Follows outside changes (clearing filters) without rewriting `3.` or
  // `３．５` while it is being typed.
  useEffect(() => {
    setText((current) =>
      parseRatingInput(current) === (value ?? null)
        ? current
        : value == null
          ? ''
          : value.toFixed(1),
    )
  }, [value])
  const invalid = text.trim() !== '' && parseRatingInput(text) === null
  return (
    <label className="inline-flex items-center gap-1.5" htmlFor={id}>
      <span className="text-xs text-muted-foreground">評価の{label}</span>
      <input
        aria-invalid={invalid || undefined}
        className={`${inputClassName} h-9 w-20 tabular-nums`}
        id={id}
        inputMode="decimal"
        placeholder={placeholder}
        type="text"
        value={text}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          if (!next.trim()) onChange(undefined)
          else {
            const rating = parseRatingInput(next)
            if (rating !== null) onChange(rating)
          }
        }}
      />
    </label>
  )
}

/**
 * Large covers in rows, like a bookshop's shelf: the cover leads, with the
 * title and author under it. A series shows its first volume on a stack.
 */
function CoverGrid({
  entries,
  selection,
  onExpand,
}: {
  entries: ListEntry[]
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
              label={`${entry.seriesName}の${entry.books.length}冊を選択`}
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
                    {entry.books.length}冊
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
              label={`${entry.book.title}を選択`}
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
                    いまは{entry.book.temporaryLocation}
                  </span>
                )}
              </div>
              <h3 className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">
                {entry.book.title}
              </h3>
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                {formatAuthors(entry.book.authors) || '著者未登録'}
              </span>
            </BookLink>
            <RatingStars className="mt-1" rating={entry.book.rating} />
          </li>
        ),
      )}
    </ul>
  )
}

function BookCard({ book, selection }: { book: Book; selection: Selection }) {
  const shared = useShared()
  const amazon = book.amazonProductUrl || book.amazonUrl
  return (
    <article
      // The title link covers the whole card; other links sit above it.
      className={cn(
        'group/item relative flex min-w-0 gap-4 rounded-2xl border p-4 transition-colors hover:bg-muted/40',
        selection.state([book.id]) === 'all' && 'border-primary bg-primary/5',
      )}
    >
      <SelectBox
        ids={[book.id]}
        label={`${book.title}を選択`}
        selection={selection}
      />
      <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
        <BookCover book={book} />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold leading-snug [overflow-wrap:anywhere]">
          <BookLink
            book={book}
            className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {book.title}
          </BookLink>
        </h3>
        {(book.seriesName || book.label) && (
          <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {book.seriesName}
            {book.seriesName && book.volumeNumber
              ? ` ${book.volumeNumber}`
              : ''}
            {book.seriesName && book.label ? ' · ' : ''}
            {book.label}
          </p>
        )}
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {formatAuthors(book.authors) || '著者未登録'}
        </p>
        <p className="mt-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {shared
            ? book.publisher
            : `所持 ${book.copies.reduce((total, copy) => total + copy.quantity, 0)}冊`}
          {!shared && book.publisher ? ` · ${book.publisher}` : ''}
          {book.locationName ? ` · ${book.locationName}` : ''}
        </p>
        {book.temporaryLocation && (
          <p className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-300 [overflow-wrap:anywhere]">
            いまは{book.temporaryLocation}
          </p>
        )}
        <RatingStars className="mt-1.5" rating={book.rating} />
        <div className="mt-2 flex flex-wrap gap-1">
          {book.readingStatus && (
            <ReadingStatusBadge status={book.readingStatus} />
          )}
          {book.genres?.map((genre) => (
            <span
              className="inline-flex rounded-full border px-2 py-0.5 text-xs font-medium"
              key={genre}
            >
              {bookGenreLabels[genre]}
            </span>
          ))}
          {book.copies.some((copy) => copy.acquisitionCondition === 'used') && (
            <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
              中古
            </span>
          )}
          {book.tags.map((tag) => (
            <span
              className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium"
              key={tag}
            >
              {tag}
            </span>
          ))}
          {book.language !== 'ja' && (
            <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
              {{ ko: '韓国語', en: '英語', other: 'その他' }[book.language]}
            </span>
          )}
        </div>
        {amazon && (
          <a
            className="relative z-10 mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-accent"
            href={amazon}
            target="_blank"
            rel="noreferrer"
          >
            {book.amazonProductUrl ? 'Amazonの販売ページ' : 'Amazonで検索'}
            <ExternalLink className="size-4" />
          </a>
        )}
      </div>
    </article>
  )
}

/**
 * A copy of the frame's horizontal scrollbar pinned to the bottom of the
 * screen. The frame's own scrollbar is at its bottom edge, which stays below
 * the screen until the page is scrolled down to the end of the table; this
 * one is shown while that edge is out of sight, and both scroll together.
 */
function FloatingScrollbar({
  frame,
}: {
  frame: React.RefObject<HTMLDivElement | null>
}) {
  const bar = useRef<HTMLDivElement>(null)
  const edge = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [overflowing, setOverflowing] = useState(false)
  const [edgeVisible, setEdgeVisible] = useState(true)

  useEffect(() => {
    const target = frame.current
    if (!target) return
    const measure = () => {
      setWidth(target.scrollWidth)
      setOverflowing(target.scrollWidth > target.clientWidth + 1)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    if (target.firstElementChild) observer.observe(target.firstElementChild)
    return () => observer.disconnect()
  }, [frame])

  useEffect(() => {
    const target = edge.current
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) =>
      setEdgeVisible(entry.isIntersecting),
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const target = frame.current
    const copy = bar.current
    if (!target || !copy) return
    // Setting the same scrollLeft fires no event, so this cannot loop.
    const fromFrame = () => {
      if (copy.scrollLeft !== target.scrollLeft)
        copy.scrollLeft = target.scrollLeft
    }
    const fromBar = () => {
      if (target.scrollLeft !== copy.scrollLeft)
        target.scrollLeft = copy.scrollLeft
    }
    fromFrame()
    target.addEventListener('scroll', fromFrame, { passive: true })
    copy.addEventListener('scroll', fromBar, { passive: true })
    return () => {
      target.removeEventListener('scroll', fromFrame)
      copy.removeEventListener('scroll', fromBar)
    }
  }, [frame, overflowing, edgeVisible])

  const shown = overflowing && !edgeVisible
  return (
    <>
      {/* Marks the frame's bottom edge, where its own scrollbar is. */}
      <div aria-hidden="true" className="h-px" ref={edge} />
      <div
        aria-hidden="true"
        className={cn(
          // Phones swipe the table itself, so the copy is for wider screens.
          'sticky bottom-0 z-20 hidden overflow-x-auto overflow-y-hidden rounded-b-xl border bg-background/95 backdrop-blur sm:block',
          !shown && 'invisible h-0 border-0',
        )}
        data-testid="book-table-scrollbar"
        ref={bar}
      >
        <div style={{ width, height: 1 }} />
      </div>
    </>
  )
}

const copyCount = (book: Book) =>
  book.copies.reduce((total, copy) => total + copy.quantity, 0)

/** `読了 70・積読 2` for the books of a series, or one badge if all agree. */
function StatusSummary({ books }: { books: Book[] }) {
  const counts = statusCounts(books)
  const present = readingStatuses.filter((status) => counts.has(status))
  if (present.length === 1) return <ReadingStatusBadge status={present[0]} />
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {present
        .map((status) => `${readingStatusLabels[status]} ${counts.get(status)}`)
        .join('・')}
    </span>
  )
}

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
  books: Book[],
  read: (book: Book) => string | null | undefined,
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
  book: (book: Book) => React.ReactNode
  series: (group: SeriesGroup) => React.ReactNode
}

const nowrap = 'px-3 py-2 whitespace-nowrap'

/** Cells for every column; the title cell is drawn by the table itself. */
const columnSpecs: Record<Exclude<TableColumn, 'title'>, ColumnSpec> = {
  series: {
    label: 'シリーズ・巻',
    className: 'max-w-48 truncate px-3 py-2',
    book: (book) =>
      book.seriesName
        ? `${book.seriesName}${book.volumeNumber ? ` ${book.volumeNumber}` : ''}`
        : '',
    series: (group) => volumeRange(group.books) ?? '',
  },
  label: {
    label: 'レーベル',
    className: 'max-w-40 truncate px-3 py-2',
    book: (book) => [book.label, book.labelNumber].filter(Boolean).join(' '),
    series: (group) =>
      [...new Set(group.books.map((book) => book.label).filter(Boolean))].join(
        '、',
      ),
  },
  authors: {
    label: '著者',
    className: 'max-w-48 truncate px-3 py-2',
    book: (book) => formatAuthors(book.authors),
    series: (group) => formatAuthors(group.books[0].authors),
  },
  publisher: {
    label: '出版社',
    className: 'max-w-40 truncate px-3 py-2',
    book: (book) => book.publisher ?? '',
    series: (group) => group.books[0].publisher ?? '',
  },
  published: {
    label: '発売日',
    className: nowrap,
    book: (book) => book.publishedDate ?? '',
    series: (group) => latest(group.books, (book) => book.publishedDate) ?? '',
  },
  status: {
    label: '状況',
    className: nowrap,
    book: (book) =>
      book.readingStatus && <ReadingStatusBadge status={book.readingStatus} />,
    series: (group) => <StatusSummary books={group.books} />,
  },
  genres: {
    label: 'ジャンル',
    className: nowrap,
    book: (book) => formatGenres(book.genres),
    series: (group) => formatGenres(group.books[0].genres),
  },
  rating: {
    label: '評価',
    className: nowrap,
    book: (book) => <RatingStars rating={book.rating} />,
    series: (group) => <RatingSummaryView summary={group.rating} />,
  },
  location: {
    label: '置き場所',
    className: 'max-w-40 truncate px-3 py-2',
    book: (book) =>
      book.temporaryLocation
        ? `${book.temporaryLocation}（一時）`
        : bookLocations(book).join('、'),
    series: (group) =>
      [...new Set(group.books.flatMap(bookLocations))].join('、'),
  },
  copies: {
    label: '冊数',
    className: 'px-3 py-2 text-right tabular-nums',
    book: (book) => copyCount(book),
    series: (group) =>
      group.books.reduce((total, book) => total + copyCount(book), 0),
  },
  added: {
    label: '登録日',
    className: `${nowrap} tabular-nums`,
    book: (book) => formatDay(book.createdAt),
    series: (group) => formatDay(latest(group.books, (book) => book.createdAt)),
  },
  updated: {
    label: '更新日',
    className: `${nowrap} tabular-nums`,
    book: (book) => formatDay(book.updatedAt),
    series: (group) => formatDay(latest(group.books, (book) => book.updatedAt)),
  },
}

/**
 * Spreadsheet-like rows: no covers, one line per book or series. The column
 * the list is sorted by comes first (評価 when sorting by rating), so a
 * phone shows it beside the title. On wide screens the table scrolls in its
 * own frame with a sticky header, and a copy of its horizontal scrollbar
 * stays at the bottom of the screen. On phones the frame only scrolls
 * sideways, so an up-and-down swipe always moves the page and the table does
 * not drift diagonally; it also stops at its edges instead of stretching.
 */
function BookTable({
  entries,
  selection,
  sort,
  onExpand,
}: {
  entries: ListEntry[]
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
  const open = (book: Book) => {
    if (shared) return
    void navigate({
      to: '/library/$bookId',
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
                  <span className="sr-only">選択</span>
                </th>
              )}
              {columns.map((column) => (
                <th
                  className="px-3 py-2 font-medium whitespace-nowrap"
                  key={column}
                  scope="col"
                >
                  {column === 'title' ? 'タイトル' : columnSpecs[column].label}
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
                      `${entry.seriesName}の${entry.books.length}冊を選択`,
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
                            {entry.seriesName}（{entry.books.length}冊）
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
                  {checkCell([book.id], `${book.title}を選択`)}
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

/** One card for a whole series, shown by its lowest volume's cover. */
function SeriesCard({
  group,
  selection,
  onExpand,
}: {
  group: SeriesGroup
  selection: Selection
  onExpand: (seriesName: string) => void
}) {
  const shared = useShared()
  const [first] = group.books
  const range = volumeRange(group.books)
  const ids = group.books.map((book) => book.id)
  return (
    <article
      // The series button covers the card and opens its volumes; the link
      // to the first volume sits above it.
      className={cn(
        'group/item relative flex min-w-0 gap-4 rounded-2xl border bg-muted/20 p-4 transition-colors hover:bg-muted/40',
        selection.state(ids) === 'all' && 'border-primary bg-primary/5',
      )}
      data-testid="series-card"
    >
      <SelectBox
        ids={ids}
        label={`${group.seriesName}の${group.books.length}冊を選択`}
        selection={selection}
      />
      {/* A second cover behind the first shows the card holds several books. */}
      <div className="relative h-28 w-20 shrink-0">
        <div className="absolute inset-0 translate-x-1.5 -translate-y-1.5 rounded-md border bg-muted" />
        <div className="absolute inset-0 overflow-hidden rounded-md border bg-muted">
          <BookCover book={first} />
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold leading-snug [overflow-wrap:anywhere]">
          <button
            className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
            type="button"
            onClick={() => onExpand(group.seriesName)}
          >
            {group.seriesName}
          </button>
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {group.books.length}冊{range ? `（${range}）` : ''}
        </p>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {formatAuthors(first.authors) || '著者未登録'}
        </p>
        <RatingSummaryView className="mt-1.5" summary={group.rating} />
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <StatusSummary books={group.books} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex min-h-9 items-center rounded-lg border bg-background px-3 text-sm font-medium"
          >
            {group.books.length}冊を表示
          </span>
          {!shared && (
            <Link
              className="relative z-10 inline-flex min-h-9 items-center px-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              to="/library/$bookId"
              params={{ bookId: encodeBookId(first.id) }}
            >
              {first.magazine
                ? (first.volumeNumber ?? '最初の号')
                : first.volumeNumber
                  ? `${first.volumeNumber}巻`
                  : '最初の巻'}
              の詳細
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}
