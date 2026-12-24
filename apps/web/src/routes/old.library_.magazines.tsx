import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useSyncExternalStore } from 'react'
import { Newspaper } from 'lucide-react'

import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'

import { BackLink } from '#/components/back-link'
import { BookList } from '#/components/book-list/book-list'
import { LibraryGate } from '#/components/library-gate'
import { LibraryKindNav } from '#/components/library-kind-nav'
import { Loading } from '#/components/loading'
import { MagazineScanner } from '#/components/barcode-scanner/magazine-scanner'
import { IssueForm } from '#/components/magazines/issue-form'
import { ScanSection } from '#/components/magazines/scan-section'
import { useIssueRegistration } from '#/components/magazines/use-issue-registration'
import { Button } from '#/components/ui/button'
import { parseBookListView } from '#/lib/book-list/book-list-view'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { useLibraryCache } from '#/lib/library-cache-provider'

import { textOf } from '#/lib/text/text'
import libraryText from '#/text/library.gen'

const say = textOf(libraryText)
// Magazines (雑誌): issues registered one by one, listed by magazine. They
// have no ISBN, and nothing is asked of anyone: the barcode gives the
// 雑誌コード, the issue and the price; the magazine's name comes from the
// user, and from the issues of it registered before.

export const Route = createFileRoute('/old/library_/magazines')({
  component: GatedMagazines,
  validateSearch: (search: Record<string, unknown>): BookListView =>
    parseBookListView(search, {
      statuses: readingStatuses,
      genres: bookGenres,
    }),
})

function GatedMagazines() {
  return (
    <LibraryGate>
      <Magazines />
    </LibraryGate>
  )
}

function Magazines() {
  const cache = useLibraryCache()
  const view = Route.useSearch()
  const navigate = Route.useNavigate()
  const listDefaults = useListDefaults('magazines')
  const list = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot,
    cache.getSnapshot,
  )
  const magazines = useMemo(
    () => (list.data ?? []).filter((book) => book.magazine),
    [list.data],
  )
  const locationNames = useMemo(
    () =>
      [
        ...new Set(
          (list.data ?? []).flatMap((book) =>
            book.copies.map((c) => c.locationName).filter(Boolean),
          ),
        ),
      ] as string[],
    [list.data],
  )
  const names = useMemo(
    () =>
      [
        ...new Set(magazines.map((m) => m.seriesName).filter(Boolean)),
      ] as string[],
    [magazines],
  )
  const reg = useIssueRegistration(magazines)

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/old">{say('library.back-link')}</BackLink>
      <header>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Newspaper className="size-4" /> Magazines
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          {say('library-magazines.h1')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {say('library-magazines.p', { length: magazines.length })}
        </p>
      </header>

      <div className="mt-6">
        <LibraryKindNav current="magazines" />
      </div>

      <ScanSection reg={reg} />

      {reg.error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {reg.error}
        </p>
      )}
      {reg.notice && (
        <p
          role="status"
          className="mt-4 rounded-xl border bg-muted/50 p-4 text-sm"
        >
          {reg.notice}
        </p>
      )}

      {reg.draft && (
        <IssueForm
          draft={reg.draft}
          locationNames={locationNames}
          names={names}
          saving={reg.saving}
          update={reg.update}
          onCancel={() => reg.setDraft(undefined)}
          onSave={reg.save}
        />
      )}

      <section aria-labelledby="magazines-heading" className="mt-10">
        <h2 id="magazines-heading" className="text-lg font-semibold">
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
          <Loading className="mt-4" label={say('library-magazines.label')} />
        ) : !list.data ? null : magazines.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            {say('library-magazines.div')}
          </div>
        ) : (
          <BookList
            books={magazines}
            defaults={listDefaults.defaults}
            view={view}
            onSaveDefaults={listDefaults.save}
            onViewChange={(next) =>
              void navigate({ search: next, replace: true, resetScroll: false })
            }
          />
        )}
      </section>

      {reg.showScanner && (
        <MagazineScanner
          onClose={() => reg.setShowScanner(false)}
          onDetected={(code, addOn) => {
            reg.setShowScanner(false)
            reg.openIssue(code, addOn)
          }}
        />
      )}
    </main>
  )
}
