import { createFileRoute } from '@tanstack/react-router'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { LibraryBig, Plus } from 'lucide-react'
import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'
import { BackLink } from '#/components/back-link'
import { noSuggestions } from '#/components/book-detail/types'
import { BookList } from '#/components/book-list/book-list'
import { BarcodeEntry } from '#/components/book-registration/barcode-entry'
import { RegistrationForm } from '#/components/book-registration/registration-form'
import { useBookRegistration } from '#/components/book-registration/use-book-registration'
import { IsbnScanner } from '#/components/barcode-scanner/isbn-scanner'
import { LibraryGate } from '#/components/library-gate'
import { LibraryKindNav } from '#/components/library-kind-nav'
import { Loading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { parseBookListView } from '#/lib/book-list/book-list-view'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'
import { bookSuggestions } from '#/lib/book-list/book-suggestions'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { useRememberedListView } from '#/lib/use-remembered-list-view'

import { textOf } from '#/lib/text/text'
import libraryText from '#/text/library.gen'

const say = textOf(libraryText)
export const Route = createFileRoute('/old/library')({
  component: GatedLibrary,
  validateSearch: (search: Record<string, unknown>): BookListView =>
    parseBookListView(search, {
      statuses: readingStatuses,
      genres: bookGenres,
    }),
})

function GatedLibrary() {
  return (
    <LibraryGate>
      <Library />
    </LibraryGate>
  )
}

function Library() {
  const barcodeInputRef = useRef<HTMLInputElement>(null)
  const session = authClient.useSession()
  const cache = useLibraryCache()
  const view = Route.useSearch()
  const navigate = Route.useNavigate()
  const listDefaults = useListDefaults('books')
  useRememberedListView(
    view,
    (restored) =>
      void navigate({
        search: restored,
        hash: window.location.hash.slice(1) || undefined,
        replace: true,
        resetScroll: false,
      }),
  )
  const list = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot,
    cache.getSnapshot,
  )
  // Magazines have their own page (/library/magazines).
  const books = useMemo(
    () => (list.data ?? []).filter((book) => !book.magazine),
    [list.data],
  )
  const [suggestions, setSuggestions] = useState(noSuggestions)
  const [showScanner, setShowScanner] = useState(false)
  const registration = useBookRegistration(() =>
    requestAnimationFrame(() => barcodeInputRef.current?.focus()),
  )
  const { error, notice } = registration

  // Suggestions come from the list itself, not more reads.
  useEffect(() => {
    if (list.data) setSuggestions(bookSuggestions(books))
  }, [list.data, books])

  useEffect(() => {
    if (session.data)
      void cache
        .load()
        .catch(() => registration.setError(say('library.set-error')))
  }, [cache, session.data])

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/old">{say('library.back-link')}</BackLink>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LibraryBig className="size-4" /> Library
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            {say('library.h1')}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {say('library.p', { length: books.length })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => document.getElementById('isbn')?.focus()}>
            <Plus /> {say('library.button')}
          </Button>
        </div>
      </header>

      <div className="mt-6">
        <LibraryKindNav current="books" />
      </div>

      <BarcodeEntry
        inputRef={barcodeInputRef}
        searching={registration.loading}
        onCode={registration.submitCode}
        onCamera={() => setShowScanner(true)}
      />

      {error && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-4 rounded-xl border bg-muted/50 p-4 text-sm"
        >
          {notice}
        </p>
      )}

      {registration.showForm && (
        <RegistrationForm
          registration={registration}
          suggestions={suggestions}
        />
      )}

      <section
        id="registered-books"
        aria-labelledby="registered-books-heading"
        className="mt-10 scroll-mt-6"
      >
        <h2 id="registered-books-heading" className="text-lg font-semibold">
          {say('library.h2')}
        </h2>
        {list.error && (
          <p role="alert" className="mt-4 text-sm">
            {list.error}{' '}
            <Button variant="outline" onClick={() => void cache.load()}>
              {say('library.button-2')}
            </Button>
          </p>
        )}
        {!list.data && list.loading ? (
          <Loading className="mt-4" label={say('library.label')} />
        ) : !list.data ? null : books.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            {say('library.div')}
          </div>
        ) : (
          <BookList
            books={books}
            defaults={listDefaults.defaults}
            view={view}
            onSaveDefaults={listDefaults.save}
            onViewChange={(next) =>
              void navigate({ search: next, replace: true, resetScroll: false })
            }
          />
        )}
      </section>

      {showScanner && (
        <IsbnScanner
          onClose={() => setShowScanner(false)}
          onDetected={({ isbn, priceCode }) => {
            setShowScanner(false)
            if (priceCode) registration.updatePriceCode(priceCode)
            void registration.lookup(isbn, priceCode ?? undefined)
          }}
        />
      )}
    </main>
  )
}
