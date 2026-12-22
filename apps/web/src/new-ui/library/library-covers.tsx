import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import { BookCover } from '#/components/book-cover'
import { describeConditions } from '#/components/book-list/describe-conditions'
import { useProgressiveReveal } from '#/components/book-list/use-progressive-reveal'
import { activeFilterCount } from '#/lib/book-list/book-list-view'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { filterAndSortBooks } from '#/lib/book-list/filter-books'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'
import { authClient } from '#/lib/auth-client'
import { cn } from '#/lib/utils'
import type { ListedBook } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { fallbackListDefaults } from '../../../../shared/list-view'
import type { ListDefaults } from '../../../../shared/list-view'
import { groupBySeries, volumeRange } from '../../../../shared/series-groups'
import type { ListEntry, SeriesGroup } from '../../../../shared/series-groups'
import {
  FilterDialog,
  LibraryRegister,
  LibraryToolbar,
  SortDialog,
} from './library-tools'
import { BookLink, LibraryTable } from './library-table'
import { NewRatingStars, NewRatingSummary } from './new-rating'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

/** How the new library shows its books: covers, or a table (no cards). */
type NewLayout = 'cover' | 'table'

/** Where the user has kept no defaults: each series once, as the current page shows it. */
const newDefaults: ListDefaults = { ...fallbackListDefaults, group: 'series' }

/** The books of the library, magazines aside (they have their own page). */
export function useLibraryBooks() {
  const session = authClient.useSession()
  const cache = useLibraryCache()
  const list = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot,
    cache.getSnapshot,
  )
  useEffect(() => {
    if (session.data) void cache.load().catch(() => undefined)
  }, [cache, session.data])
  const books = useMemo(
    () => list.data?.filter((book) => !book.magazine),
    [list.data],
  )
  return { books, error: list.error }
}

/**
 * The books as their covers, side by side like a bookshop's shelf, each
 * with its title under it; pressing one opens it (the current page, for
 * now). More come as the end comes into view. Above them, at the right,
 * 絞り込み and 並び替え, each opening its own window. `query` is the search
 * box's text as typed (the address follows once typing pauses).
 */
export function LibraryCovers({
  view,
  query,
  onViewChange,
  onClearSearch,
  onRegister,
  picked,
  onPick,
}: {
  view: BookListView
  query: string
  onViewChange: (view: BookListView) => void
  onClearSearch: () => void
  /** Opens the window to add a book. */
  onRegister: () => void
  /** The book whose details the right column shows. */
  picked: string | undefined
  onPick: (id: string) => void
}) {
  const { books, error } = useLibraryBooks()
  const { defaults } = useListDefaults('books', newDefaults)
  const sort = view.sort ?? defaults.sort
  const group = view.group ?? defaults.group
  // The cards are gone from here: a default of cards shows the covers.
  const layout: NewLayout =
    (view.layout ?? defaults.layout) === 'table' ? 'table' : 'cover'
  const effective = useMemo(
    () => ({ ...view, q: query || undefined, sort }),
    [view, query, sort],
  )
  const shown = useMemo(
    () => (books ? filterAndSortBooks(books, effective) : undefined),
    [books, effective],
  )
  // A series shows once, by its lowest volume; one chosen in the series
  // filter is opened into its volumes.
  const entries = useMemo<ListEntry<ListedBook>[] | undefined>(
    () =>
      shown &&
      (group === 'series'
        ? groupBySeries(shown, view.series ?? [])
        : shown.map((book) => ({ kind: 'book', book }))),
    [shown, group, view.series],
  )
  const reveal = useProgressiveReveal(
    entries?.length ?? 0,
    true,
    JSON.stringify(effective),
  )
  const [dialog, setDialog] = useState<'filters' | 'sort' | null>(null)
  const closeDialog = () => setDialog(null)
  if (!books || !shown || !entries)
    return (
      <p
        role={error ? 'alert' : 'status'}
        className={
          error
            ? 'px-4 py-12 text-center text-n-danger'
            : 'px-4 py-12 text-center text-n-muted'
        }
      >
        {error ? say('failed') : say('loading')}
      </p>
    )
  if (!books.length)
    return (
      <div className="px-4 py-12 text-center">
        <p className="leading-[1.8] text-n-muted">{say('empty')}</p>
        {/* The way to add one, at every width (narrower, the right column
            with its own is gone). */}
        <LibraryRegister
          className="mt-4 h-9 px-4 text-n-sm"
          onOpen={onRegister}
        />
      </div>
    )
  const set = (patch: Partial<BookListView>) =>
    onViewChange({ ...view, ...patch })
  // Opens a series into its volumes (the series filter).
  const expand = (seriesName: string) =>
    set({ series: [...new Set([...(view.series ?? []), seriesName])] })
  // Clears the search and every filter; the order stays.
  const clear = () => {
    onClearSearch()
    onViewChange({ sort: view.sort, group: view.group, layout: view.layout })
  }
  return (
    <>
      <LibraryToolbar
        total={books.length}
        shown={shown.length}
        filterCount={activeFilterCount(view)}
        sort={sort}
        group={group}
        layout={layout}
        onRegister={onRegister}
        onGroup={(next) => set({ group: next })}
        onLayout={(next) => set({ layout: next })}
        conditions={describeConditions(view, query)}
        onFilters={() => setDialog('filters')}
        onSort={() => setDialog('sort')}
        onClear={clear}
      />
      {shown.length === 0 ? (
        <p className="px-4 py-12 text-center text-n-muted">{say('no-match')}</p>
      ) : layout === 'table' ? (
        <LibraryTable
          entries={entries.slice(0, reveal.visible)}
          picked={picked}
          onPick={onPick}
          onExpand={expand}
        />
      ) : (
        <ul
          aria-label={say('covers')}
          className="grid grid-cols-3 gap-x-3 gap-y-5 px-4 py-4 sm:grid-cols-[repeat(auto-fill,minmax(120px,1fr))] sm:gap-x-4"
        >
          {entries.slice(0, reveal.visible).map((entry) =>
            entry.kind === 'series' ? (
              <li key={`series:${entry.seriesName}`} className="min-w-0">
                <SeriesCover
                  group={entry}
                  onOpen={() => expand(entry.seriesName)}
                />
              </li>
            ) : (
              <li key={entry.book.id} className="min-w-0">
                <CoverLink
                  book={entry.book}
                  picked={entry.book.id === picked}
                  onPick={onPick}
                />
                <NewRatingStars rating={entry.book.rating} className="mt-1" />
              </li>
            ),
          )}
        </ul>
      )}
      {reveal.hasMore && <div ref={reveal.sentinel} className="h-px" />}
      {dialog === 'filters' && (
        <FilterDialog
          books={books}
          view={view}
          shown={shown.length}
          onChange={set}
          onClear={clear}
          onClose={closeDialog}
        />
      )}
      {dialog === 'sort' && (
        <SortDialog
          sort={sort}
          onChange={(next) => set({ sort: next })}
          onClose={closeDialog}
        />
      )}
    </>
  )
}

const coverBox =
  'flex aspect-[2/3] overflow-hidden rounded-sm border border-n-line bg-n-surface group-hover:opacity-85 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-n-accent'

function CoverLink({
  book,
  picked,
  onPick,
}: {
  book: ListedBook
  picked: boolean
  onPick: (id: string) => void
}) {
  return (
    <BookLink
      book={book}
      onPick={onPick}
      className="group block focus-visible:outline-none"
    >
      <div
        aria-current={picked ? 'true' : undefined}
        className={cn(
          coverBox,
          picked && 'outline-2 outline-offset-2 outline-n-accent',
        )}
      >
        <BookCover book={book} iconClassName="text-n-muted" />
      </div>
      <span className="mt-1.5 line-clamp-2 text-n-xs leading-snug group-hover:underline">
        {book.title}
      </span>
    </BookLink>
  )
}

/**
 * A whole series as one cover, its lowest volume's, on a second one
 * behind it, with how many volumes; pressing it shows them all (the series
 * filter, cleared like any other).
 */
function SeriesCover({
  group,
  onOpen,
}: {
  group: SeriesGroup<ListedBook>
  onOpen: () => void
}) {
  const range = volumeRange(group.books)
  return (
    <>
      <button
        type="button"
        aria-label={say('series-open', {
          name: group.seriesName,
          count: group.books.length,
        })}
        className="group block w-full text-left focus-visible:outline-none"
        onClick={onOpen}
      >
        <div className="relative">
          <div className="absolute inset-0 translate-x-1 -translate-y-1 rounded-sm border border-n-line bg-n-surface" />
          <div className={`relative ${coverBox}`}>
            <BookCover book={group.books[0]} iconClassName="text-n-muted" />
            <span className="absolute right-1 bottom-1 rounded-full bg-n-ink/80 px-1.5 text-n-xs font-bold text-n-bg tabular-nums">
              {say('series-count', { count: group.books.length })}
            </span>
          </div>
        </div>
        <span className="mt-1.5 line-clamp-2 text-n-xs leading-snug font-bold group-hover:underline">
          {group.seriesName}
        </span>
        {range && (
          <span className="block truncate text-n-xs text-n-muted">{range}</span>
        )}
      </button>
      <NewRatingSummary summary={group.rating} className="mt-1" />
    </>
  )
}
