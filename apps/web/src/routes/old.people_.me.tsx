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
import { useMyProfile } from '#/lib/profile/my-profile'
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
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
// The owner's own shelf, exactly as followers are given it (4.9): the same
// projection the sync writes, made from the books on this device.

export const Route = createFileRoute('/old/people_/me')({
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
  if (keyring.status === 'loading')
    return <PageLoading label={say('people.label')} />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <BackLink to="/old/people">{say('people-id.back-link')}</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">
        {say('people-me.h1')}
      </h1>
      <OwnProfile />
      <OwnSleep />
      <h2 className="mt-8 text-xl font-semibold">{say('people-id.h1-2')}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{say('people-me.p')}</p>
      {keyring.status === 'error' && (
        <FormAlert className="mt-6" message={keyring.error} />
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

  if (message) return <FormAlert className="mt-6" message={message} />
  if (books === undefined) return <PageLoading label={say('people-id.label')} />
  if (books === null)
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        {say('people-me.p-2')}
      </p>
    )
  return (
    <>
      {books.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {say('people-me.p-3')}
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
      aria-label={say('people-me.aria-label')}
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
            {say('people-me.p-4')}
          </p>
        )}
      </div>
      <Button asChild size="sm" variant="outline">
        <Link to="/old/settings/profile">{say('people-me.link')}</Link>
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
      <section aria-label={say('people-id.title')} className="mt-8">
        <h2 className="text-xl font-semibold">{say('people-id.title')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {say('people-me.p-5')}
          <Link
            className="underline underline-offset-4"
            to="/old/settings/sleep"
          >
            {say('people-me.link-2')}
          </Link>
          {say('people-me.p-6')}
        </p>
      </section>
    )
  return (
    <>
      {dayStartHour === undefined ? (
        <PageLoading label={say('people-me.label')} />
      ) : (
        <SleepAnalysis
          dayStartHour={dayStartHour}
          title={say('people-id.title')}
        />
      )}
      <p className="mt-2 text-sm text-muted-foreground">
        {say('people-me.p-7')}
      </p>
    </>
  )
}
