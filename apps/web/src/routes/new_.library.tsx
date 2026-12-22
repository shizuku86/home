import { createFileRoute } from '@tanstack/react-router'

import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'
import { useSearchQuery } from '#/components/book-list/use-search-query'
import { parseBookListView } from '#/lib/book-list/book-list-view'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { libraryRoute } from '#/lib/library-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { LibraryCovers, useLibraryBooks } from '#/new-ui/library/library-covers'
import { LibrarySearch } from '#/new-ui/library/library-tools'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

export const Route = createFileRoute('/new_/library')({
  head: () => ({ meta: [{ title: say('title') }] }),
  validateSearch: (search: Record<string, unknown>): BookListView =>
    parseBookListView(search, {
      statuses: readingStatuses,
      genres: bookGenres,
    }),
  component: NewLibrary,
})

/**
 * The new library (試作, docs/new-ui.md): the middle wide, its covers side
 * by side under 絞り込み and 並び替え; the right column narrow, the search
 * box at its top and the rest kept for other people's shelves. The search,
 * filters and order are kept in the address, as on the current page.
 */
function NewLibrary() {
  const view = Route.useSearch()
  const navigate = Route.useNavigate()
  const change = (next: BookListView) =>
    void navigate({ search: next, replace: true, resetScroll: false })
  const search = useSearchQuery(view, change)
  const open = libraryRoute.useStatus() === 'open'
  return (
    <NewFrame
      wide
      title={say('title')}
      subtitle={<Count />}
      side={open ? <LibrarySearch input={search.input} /> : undefined}
    >
      <NewSpaceGate
        route={libraryRoute}
        name={say('title')}
        opening={say('opening')}
        current="/library"
      >
        {/* Narrower, the right column is gone: the box tops the middle. */}
        <LibrarySearch input={search.input} className="px-4 pt-3 lg:hidden" />
        <LibraryCovers
          view={view}
          query={search.query}
          onViewChange={change}
          onClearSearch={search.clear}
        />
      </NewSpaceGate>
    </NewFrame>
  )
}

/** How many books, once read (the line is kept meanwhile). */
function Count() {
  const { books } = useLibraryBooks()
  return (
    <span className={books ? undefined : 'invisible'}>
      {say('count', { count: (books?.length ?? 0).toLocaleString() })}
    </span>
  )
}
