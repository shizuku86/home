import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Avatar } from '#/components/avatar'
import { SignInRequired } from '#/components/sign-in-required'
import { BackLink } from '#/components/back-link'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { errorText } from '#/lib/error-text'
import { PageLoading } from '#/components/loading'
import { SleepAnalysis } from '#/components/sleep-analysis/sleep-analysis'
import { SharedShelfList } from '#/components/shared-shelf-list'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useMyProfile } from '#/lib/profile'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { loadSleepSettings } from '#/lib/sleep/sleep-settings'
import { parseBookListView, sharedView } from '#/lib/book-list/book-list-view'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { shelfBooks } from '#/lib/shelf/shelf-books'
import type { Shelf } from '#/lib/shelf/shelf-book'
import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'

// The owner's own shelf, exactly as followers are given it (4.9): the same
// projection the sync writes, made from the books on this device.

export const Route = createFileRoute('/people_/me')({
  component: OwnShelf,
  validateSearch: (search: Record<string, unknown>): BookListView =>
    sharedView(
      parseBookListView(search, {
        statuses: readingStatuses,
        genres: bookGenres,
      }),
    ),
})

function OwnShelf() {
  const keyring = useKeyring()
  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <BackLink to="/people">みんなへ戻る</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">
        ほかの人から見たあなた
      </h1>
      <OwnProfile />
      <OwnSleep />
      <h2 className="mt-8 text-xl font-semibold">本棚</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        許可したフォロワーには、この通りに見えています。公開した本だけが並び、読書メモ・価格・置き場所は見えません。
      </p>
      {keyring.status === 'error' && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {keyring.error}
        </p>
      )}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && <Books />}
    </main>
  )
}

function Books() {
  const { ownShelf } = useSealedLibrary()
  const view = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [shelf, setShelf] = useState<Shelf | null>()
  const books = useMemo(() => shelf && shelfBooks(shelf.books), [shelf])
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let current = true
    ownShelf()
      .then((own) => {
        if (current) setShelf(own ?? null)
      })
      .catch((cause: unknown) => {
        if (current) setMessage(errorText(cause))
      })
    return () => {
      current = false
    }
  }, [ownShelf])

  if (message)
    return (
      <p role="alert" className="mt-6 text-sm text-destructive">
        {message}
      </p>
    )
  if (books === undefined) return <PageLoading label="本棚を開いています…" />
  if (books === null)
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        蔵書を開けませんでした。
      </p>
    )
  return (
    <>
      {books.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          公開している本はまだありません。本の詳細で「公開する」を押すか、本を選んで「まとめて設定」から公開できます。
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

/** The profile every signed-in user sees (4.10). */
function OwnProfile() {
  const session = authClient.useSession()
  const user = session.data?.user
  const profile = useMyProfile(user?.id)
  if (!user) return null
  const name = profile?.name ?? user.name
  return (
    <section
      aria-label="プロフィール"
      className="mt-4 flex items-start gap-4 rounded-2xl border p-4"
    >
      <Avatar className="size-14 text-xl" name={name} url={profile?.iconUrl} />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{name}</p>
        {profile?.bio ? (
          <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]">
            {profile.bio}
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            自己紹介はまだありません。
          </p>
        )}
      </div>
      <Button asChild size="sm" variant="outline">
        <Link to="/settings/profile">編集</Link>
      </Button>
    </section>
  )
}

/** The sleep records, as followers see them when made public. */
function OwnSleep() {
  const { sleepVisibility } = useSealedLibrary()
  const [dayStartHour, setDayStartHour] = useState<number>()
  const isPublic = sleepVisibility === 'public'
  useEffect(() => {
    if (!isPublic) return
    let current = true
    loadSleepSettings()
      .then((settings) => {
        if (current) setDayStartHour(settings.dayStartHour)
      })
      .catch(() => {
        if (current) setDayStartHour(5)
      })
    return () => {
      current = false
    }
  }, [isPublic])
  if (!isPublic)
    return (
      <section aria-label="睡眠" className="mt-8">
        <h2 className="text-xl font-semibold">睡眠</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          睡眠記録は非公開です。
          <Link className="underline underline-offset-4" to="/settings/sleep">
            睡眠の設定
          </Link>
          で公開できます。
        </p>
      </section>
    )
  return (
    <>
      {dayStartHour === undefined ? (
        <PageLoading label="読み込んでいます…" />
      ) : (
        <SleepAnalysis dayStartHour={dayStartHour} title="睡眠" />
      )}
      <p className="mt-2 text-sm text-muted-foreground">
        許可したフォロワーには、睡眠時間と、おやすみ・おはようの時刻（直近100回分）がこの通りに見えています。
      </p>
    </>
  )
}
