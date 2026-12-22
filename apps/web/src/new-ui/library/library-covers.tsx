import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from '@tanstack/react-router'

import { BookCover } from '#/components/book-cover'
import { describeConditions } from '#/components/book-list/describe-conditions'
import { useProgressiveReveal } from '#/components/book-list/use-progressive-reveal'
import { activeFilterCount } from '#/lib/book-list/book-list-view'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { filterAndSortBooks } from '#/lib/book-list/filter-books'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'
import { authClient } from '#/lib/auth-client'
import type { ListedBook } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { encodeBookId } from '../../../../shared/book-url-id'
import { newButtonLook } from '../new-button-look'
import { FilterDialog, LibraryToolbar, SortDialog } from './library-tools'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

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
}: {
  view: BookListView
  query: string
  onViewChange: (view: BookListView) => void
  onClearSearch: () => void
}) {
  const { books, error } = useLibraryBooks()
  const { defaults } = useListDefaults('books')
  const sort = view.sort ?? defaults.sort
  const effective = useMemo(
    () => ({ ...view, q: query || undefined, sort }),
    [view, query, sort],
  )
  const shown = useMemo(
    () => (books ? filterAndSortBooks(books, effective) : undefined),
    [books, effective],
  )
  const reveal = useProgressiveReveal(
    shown?.length ?? 0,
    true,
    JSON.stringify(effective),
  )
  const [dialog, setDialog] = useState<'filters' | 'sort' | null>(null)
  const closeDialog = () => setDialog(null)
  if (!books || !shown)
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
        <Link
          to="/library"
          className={newButtonLook('secondary', 'mt-4 h-9 px-4 text-n-sm')}
        >
          {say('empty-link')}
        </Link>
      </div>
    )
  const set = (patch: Partial<BookListView>) =>
    onViewChange({ ...view, ...patch })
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
        conditions={describeConditions(view, query)}
        onFilters={() => setDialog('filters')}
        onSort={() => setDialog('sort')}
        onClear={clear}
      />
      {shown.length === 0 ? (
        <p className="px-4 py-12 text-center text-n-muted">{say('no-match')}</p>
      ) : (
        <ul
          aria-label={say('covers')}
          className="grid grid-cols-3 gap-x-3 gap-y-5 px-4 py-4 sm:grid-cols-[repeat(auto-fill,minmax(120px,1fr))] sm:gap-x-4"
        >
          {shown.slice(0, reveal.visible).map((book) => (
            <li key={book.id} className="min-w-0">
              <CoverLink book={book} />
            </li>
          ))}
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

function CoverLink({ book }: { book: ListedBook }) {
  return (
    <Link
      to="/library/$bookId"
      params={{ bookId: encodeBookId(book.id) }}
      className="group block focus-visible:outline-none"
    >
      <div className="flex aspect-[2/3] overflow-hidden rounded-sm border border-n-line bg-n-surface group-hover:opacity-85 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-n-accent">
        <BookCover book={book} iconClassName="text-n-muted" />
      </div>
      <span className="mt-1.5 line-clamp-2 text-n-xs leading-snug group-hover:underline">
        {book.title}
      </span>
    </Link>
  )
}
