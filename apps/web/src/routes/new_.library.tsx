import { useState } from 'react'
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
import { LibraryAside } from '#/new-ui/library/book-aside'
import { LibrarySearch } from '#/new-ui/library/library-tools'
import { RegisterDialog } from '#/new-ui/library/register/register-dialog'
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
 * by side under 絞り込み and 並び替え, the search box at the right of the
 * name's line; the right column narrow, 本を登録 (a window) at its top and the rest
 * kept for the way to other people's shelves. The search, filters and
 * order are kept in the address, as on the current page.
 */
function NewLibrary() {
  const view = Route.useSearch()
  const navigate = Route.useNavigate()
  const change = (next: BookListView) =>
    void navigate({ search: next, replace: true, resetScroll: false })
  const search = useSearchQuery(view, change)
  const open = libraryRoute.useStatus() === 'open'
  const [registering, setRegistering] = useState(false)
  const register = () => setRegistering(true)
  // The book whose details the right column shows (wide screens only).
  const [picked, setPicked] = useState<string>()
  return (
    <NewFrame
      wide
      title={say('title')}
      subtitle={<Count />}
      headerEnd={open ? <LibrarySearch input={search.input} /> : undefined}
      noCurrent
      aside={
        open ? (
          <LibraryAside
            picked={picked}
            onRegister={register}
            onUnpick={() => setPicked(undefined)}
          />
        ) : (
          <div />
        )
      }
    >
      <NewSpaceGate
        route={libraryRoute}
        name={say('title')}
        opening={say('opening')}
        current="/library"
      >
        <LibraryCovers
          view={view}
          query={search.query}
          onViewChange={change}
          onClearSearch={search.clear}
          onRegister={register}
          picked={picked}
          onPick={setPicked}
        />
        {registering && (
          <RegisterDialog onClose={() => setRegistering(false)} />
        )}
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
