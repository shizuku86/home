import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Avatar } from '#/components/avatar'
import { BackLink } from '#/components/back-link'
import { SharedShelfList } from '#/components/shared-shelf-list'
import { KeyUnlock, messageOf } from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { SleepAnalysis } from '#/components/sleep-analysis'
import { Button } from '#/components/ui/button'
import { parseBookListView, sharedView } from '#/lib/book-list'
import type { BookListView } from '#/lib/book-list'
import {
  cachedPeople,
  cachedShelf,
  loadPeople,
  loadShelves,
  readSleep,
  shelfBooks,
} from '#/lib/follows'
import type { SharedSleep } from '#/lib/shared-sleep'
import type { ShelfBook } from '#/lib/follows'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useActingAccount } from '#/lib/acting-account'
import type { Store } from '@shizuku86/e2ee'
import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'

// Someone's shelf, as their followers see it (docs/e2ee-design.md 4.9),
// with the library's search, filters and sorts.

export const Route = createFileRoute('/people_/$id')({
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
  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out')
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <BackLink to="/people">みんなへ戻る</BackLink>
      {keyring.status === 'error' && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {keyring.error}
        </p>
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
    return (
      <p role="alert" className="mt-6 text-sm text-destructive">
        選んでいたアカウントを確かめられませんでした。通信を確かめて、ページを開き直してください。
      </p>
    )
  if (!account.store) return <PageLoading label="読み込み中…" />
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
  const [shelf, setShelf] = useState<ShelfBook[] | null | undefined>(() =>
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
        if (current) setMessage(messageOf(cause))
      })
    return () => {
      current = false
    }
  }, [store, viewer, acting, id])

  const books = useMemo(() => shelf && shelfBooks(shelf), [shelf])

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
            {name ? `${name}さんの本棚` : '本棚'}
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
          title="睡眠"
        />
      )}
      {sleep && <h2 className="mt-10 text-xl font-semibold">本棚</h2>}
      {message ? (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {message}
        </p>
      ) : books === undefined ? (
        <PageLoading label="本棚を開いています…" />
      ) : books === null ? (
        <p className="mt-4 text-sm text-muted-foreground">
          フォローが許可されると、ここに本棚が表示されます。
        </p>
      ) : books.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          公開されている本はまだありません。
        </p>
      ) : (
        <SharedShelfList
          books={books}
          view={view}
          onViewChange={(next: BookListView) =>
            void navigate({ search: next, replace: true, resetScroll: false })
          }
        />
      )}
    </>
  )
}
