import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Avatar } from '#/components/avatar'
import { SignInRequired } from '#/components/sign-in-required'
import { BackLink } from '#/components/back-link'
import { SharedShelfList } from '#/components/shared-shelf-list'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { errorText } from '#/lib/error-text'
import { PageLoading } from '#/components/loading'
import { SleepAnalysis } from '#/components/sleep-analysis/sleep-analysis'
import { parseBookListView, sharedView } from '#/lib/book-list/book-list-view'
import type { BookListView } from '#/lib/book-list/book-list-view'
import {
  cachedPeople,
  cachedShelf,
  loadPeople,
  loadShelves,
} from '#/lib/follows/shelf-memory'
import { readSleep } from '#/lib/shelf/read-sleep'
import { shelfBooks } from '#/lib/shelf/shelf-books'
import type { SharedSleep } from '#/lib/shared-sleep'
import type { Shelf } from '#/lib/shelf/shelf-book'
import { useKeyring } from '#/lib/keys/keyring-context'
import { accountUnchecked, useActingAccount } from '#/lib/acting-account'
import type { Store } from '@shizuku86/e2ee'
import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
// Someone's shelf, as their followers see it (docs/e2ee-design.md 4.9),
// with the library's search, filters and sorts.

export const Route = createFileRoute('/old/people_/$id')({
  component: Shelf,
  validateSearch: (search: Record<string, unknown>): BookListView =>
    sharedView(
      parseBookListView(search, {
        statuses: readingStatuses,
        genres: bookGenres,
      }),
    ),
})

function Shelf() {
  const keyring = useKeyring()
  const { id } = Route.useParams()
  if (keyring.status === 'loading')
    return <PageLoading label={say('people.label')} />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <BackLink to="/old/people">{say('people-id.back-link')}</BackLink>
      {keyring.status === 'error' && (
        <FormAlert className="mt-6" message={keyring.error} />
      )}
      {keyring.status === 'locked' && <KeyUnlock />}
      {/* A new person (or login) starts afresh: nothing of the last shows. */}
      {keyring.status === 'unlocked' && <ActingBooks id={id} />}
    </main>
  )
}

/** The shelf as the account chosen on the みんな page sees it. */
function ActingBooks({ id }: { id: string }) {
  const account = useActingAccount()
  if (account.failed)
    return <FormAlert className="mt-6" message={accountUnchecked()} />
  if (!account.store) return <PageLoading label={say('people-list.label')} />
  // Another account or person starts afresh: nothing of the last shows.
  return (
    <Books
      key={`${account.viewer}
${id}`}
      acting={account.acting}
      store={account.store}
      viewer={account.viewer}
    />
  )
}

function Books({
  acting,
  store,
  viewer,
}: {
  acting: string | undefined
  store: Store
  viewer: string
}) {
  const { id } = Route.useParams()
  const view = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // What this tab read before shows at once; a fresh copy follows.
  const [person, setPerson] = useState(() =>
    cachedPeople(viewer)?.find((p) => p.id === id),
  )
  const name = person?.name
  const [shelf, setShelf] = useState<Shelf | null | undefined>(() =>
    cachedShelf(viewer, id),
  )
  const [message, setMessage] = useState<string>()
  // Shown only when the owner made it public; read apart from the shelf.
  const [sleep, setSleep] = useState<SharedSleep>()

  useEffect(() => {
    if (!viewer) return
    let current = true
    readSleep(store, id)
      .then((shared) => {
        if (current) setSleep(shared)
      })
      .catch(() => undefined)
    loadPeople(viewer, acting)
      .then((people) => {
        if (current) setPerson(people.find((p) => p.id === id))
      })
      .catch(() => undefined)
    loadShelves(store, viewer, [id])
      .then((shelves) => {
        if (current) setShelf(shelves.get(id) ?? null)
      })
      .catch((cause: unknown) => {
        if (current) setMessage(errorText(cause))
      })
    return () => {
      current = false
    }
  }, [store, viewer, acting, id])

  const books = useMemo(() => shelf && shelfBooks(shelf.books), [shelf])

  return (
    <>
      <div className="flex items-start gap-4">
        {person && (
          <Avatar
            className="size-14 text-xl"
            name={person.name}
            url={person.iconUrl}
          />
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">
            {name ? say('people-id.h1', { name }) : say('people-id.h1-2')}
          </h1>
          {person?.bio && (
            <p
              className="mt-1 text-sm whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]"
              data-testid="shelf-owner-bio"
            >
              {person.bio}
            </p>
          )}
        </div>
      </div>
      {sleep && (
        <SleepAnalysis
          dayStartHour={sleep.dayStartHour}
          shared={sleep.records}
          sharedMarks={sleep.marks}
          title={say('people-id.title')}
        />
      )}
      {sleep && (
        <h2 className="mt-10 text-xl font-semibold">{say('people-id.h1-2')}</h2>
      )}
      {message ? (
        <FormAlert className="mt-6" message={message} />
      ) : books === undefined ? (
        <PageLoading label={say('people-id.label')} />
      ) : books === null ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {say('people-id.p')}
        </p>
      ) : books.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {say('people-id.p-2')}
        </p>
      ) : (
        <SharedShelfList
          books={books}
          ownerView={shelf?.view}
          view={view}
          onViewChange={(next: BookListView) =>
            void navigate({ search: next, replace: true, resetScroll: false })
          }
        />
      )}
    </>
  )
}
