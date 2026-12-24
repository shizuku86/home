import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Ellipsis } from 'lucide-react'
import type { Store } from '@shizuku86/e2ee'

import { accountUnchecked } from '#/lib/acting-account'
import { accept, follow, removeFollower } from '#/lib/follows/follows-api'
import { unfollow } from '#/lib/follows/unfollow'
import { useKeyring } from '#/lib/keys/keyring-context'
import type { Person } from '#/lib/shelf/person'
import { cn } from '#/lib/utils'
import { useNewAccount } from '../new-account-context'
import { NewButton } from '../new-button'
import { FollowManageDialog, FollowUnlockDialog } from './follow-dialogs'
import type { FollowList } from './follow-lists'
import { FollowRow } from './follow-row'
import { FollowTabs } from './follow-tabs'
import { useFollowPeople } from './use-follow-people'
import type { FollowChange } from './use-follow-people'

import { textOf } from '#/lib/text/text'
import newFollowsText from '#/text/new-follows.gen'

const say = textOf(newFollowsText)

/** フォロワー or フォロー中 of the account acted as, as Twitter's. */
export function FollowPage({ list }: { list: FollowList }) {
  const account = useNewAccount()
  const user = useKeyring().authUserId
  return (
    <>
      <FollowTabs open={list} />
      {account.failed ? (
        <p role="alert" className="px-4 py-12 text-center text-n-danger">
          {accountUnchecked()}
        </p>
      ) : user && account.settled ? (
        // Another account or list starts afresh: nothing of the last shows.
        <People key={`${account.viewer} ${list}`} list={list} user={user} />
      ) : (
        <Reading />
      )}
    </>
  )
}

function Reading() {
  return (
    <p role="status" className="px-4 py-12 text-center text-n-muted">
      {say('reading')}
    </p>
  )
}

function People({ list, user }: { list: FollowList; user: string }) {
  const { acting, viewer, store } = useNewAccount()
  const { status } = useKeyring()
  const people = useFollowPeople(list, viewer, acting)
  const { busy, change } = people
  const [managed, setManaged] = useState<string>()
  // A follow or an acceptance waiting for the keys to be opened.
  const [waiting, setWaiting] = useState<(store: Store) => FollowChange>()

  const withStore = (make: (store: Store) => FollowChange) => {
    if (store) void change(make(store))
    else setWaiting(() => make)
  }
  useEffect(() => {
    if (!waiting || !store) return
    setWaiting(undefined)
    void change(waiting(store))
    // `change` is made anew each time; only the store's coming matters.
  }, [waiting, store])

  if (!people.lists)
    return people.loadError ? (
      <div className="flex flex-col items-center gap-4 px-4 py-12">
        <p role="alert" className="text-n-danger">
          {people.loadError}
        </p>
        <NewButton look="secondary" onClick={people.reload}>
          {say('reload')}
        </NewButton>
      </div>
    ) : (
      <Reading />
    )

  const { waiting: asking, listed } = people.lists
  const target = [...asking, ...listed].find((p) => p.id === managed)
  // The keys are open but the account's store is still being made.
  const notYet = !store && (status === 'unlocked' || status === 'loading')
  const end = async (made: Promise<boolean>) => {
    if (await made) setManaged(undefined)
  }

  const manage = (person: Person) => (
    <FollowActions
      person={person}
      disabled={busy || notYet}
      onFollow={() =>
        withStore((open) => ({
          person,
          send: () => follow(open, user, person, acting),
          result: { following: 'asked' },
        }))
      }
      onManage={() => {
        people.clearError()
        setManaged(person.id)
      }}
    />
  )

  return (
    <>
      {people.error && !target && (
        <p
          role="alert"
          className="border-b border-n-line px-4 py-3 text-n-sm text-n-danger"
        >
          {people.error}
        </p>
      )}
      {asking.length > 0 && (
        <section className="border-b border-n-line">
          <h2 className="px-4 pt-4 pb-1 text-n-lg font-bold">
            {say(`waiting.${list}`)}
          </h2>
          <ul>
            {asking.map((person) => (
              <FollowRow key={person.id} person={person}>
                {list === 'following' ? (
                  manage(person)
                ) : (
                  <RequestActions
                    person={person}
                    busy={busy}
                    notYet={notYet}
                    onAccept={() =>
                      withStore((open) => ({
                        person,
                        send: () => accept(open, user, person, acting),
                        result: { follower: 'accepted' },
                      }))
                    }
                    onRefuse={() =>
                      void change({
                        person,
                        send: () => removeFollower(user, person.id, acting),
                        result: { follower: 'none' },
                      })
                    }
                  />
                )}
              </FollowRow>
            ))}
          </ul>
        </section>
      )}
      {listed.length > 0 && (
        <ul aria-label={say(`tab.${list}`)}>
          {listed.map((person) => (
            <FollowRow
              key={person.id}
              person={person}
              note={
                list === 'followers' && person.follower === 'none'
                  ? say('removed')
                  : undefined
              }
            >
              {manage(person)}
            </FollowRow>
          ))}
        </ul>
      )}
      {listed.length === 0 && (
        <div className="px-8 py-12 text-center">
          <p className="text-n-xl font-extrabold">{say(`empty.${list}`)}</p>
          <p className="mt-2 leading-[1.8] text-n-muted">
            {say(`empty.${list}-note`)}
          </p>
        </div>
      )}
      <p className="px-4 py-6 text-center">
        <Link to="/old/people" className="text-n-accent hover:underline">
          {say('find')}
        </Link>
      </p>
      {target && (
        <FollowManageDialog
          person={target}
          busy={busy}
          error={people.error}
          onUnfollow={() =>
            void end(
              change({
                person: target,
                send: () => unfollow(user, target.id, acting),
                result: { following: 'none' },
              }),
            )
          }
          onRemove={() =>
            void end(
              change({
                person: target,
                send: () => removeFollower(user, target.id, acting),
                result: { follower: 'none' },
              }),
            )
          }
          onClose={() => {
            people.clearError()
            setManaged(undefined)
          }}
        />
      )}
      {waiting && <FollowUnlockDialog onClose={() => setWaiting(undefined)} />}
    </>
  )
}

/**
 * Following, or how it stands (words, not a button: ending it is in ⋯).
 * ⋯ keeps its place when there is nothing to end.
 */
function FollowActions({
  person,
  disabled,
  onFollow,
  onManage,
}: {
  person: Person
  disabled: boolean
  onFollow: () => void
  onManage: () => void
}) {
  const nothing = person.following === 'none' && person.follower !== 'accepted'
  return (
    <>
      {person.following === 'none' ? (
        <NewButton
          className="h-9 px-4 text-n-sm"
          aria-label={say('follow-label', { name: person.name })}
          disabled={disabled}
          onClick={onFollow}
        >
          {say('follow')}
        </NewButton>
      ) : (
        <span className="text-n-sm text-n-muted">
          {say(`status.${person.following}`)}
        </span>
      )}
      <button
        type="button"
        aria-label={say('manage', { name: person.name })}
        aria-haspopup="dialog"
        onClick={onManage}
        className={cn(
          'flex size-9 items-center justify-center rounded-full text-n-muted hover:bg-n-line focus-visible:outline-2 focus-visible:outline-n-accent',
          nothing && 'invisible',
        )}
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </button>
    </>
  )
}

/** Answering someone's request; once answered, what was answered. */
function RequestActions({
  person,
  busy,
  notYet,
  onAccept,
  onRefuse,
}: {
  person: Person
  busy: boolean
  notYet: boolean
  onAccept: () => void
  onRefuse: () => void
}) {
  if (person.follower !== 'asked')
    return (
      <span role="status" className="text-n-sm text-n-muted">
        {say(person.follower === 'accepted' ? 'accepted' : 'refused')}
      </span>
    )
  return (
    <>
      <NewButton
        className="h-9 px-4 text-n-sm"
        aria-label={say('accept-label', { name: person.name })}
        disabled={busy || notYet}
        onClick={onAccept}
      >
        {say('accept')}
      </NewButton>
      <NewButton
        look="secondary"
        className="h-9 px-4 text-n-sm"
        aria-label={say('refuse-label', { name: person.name })}
        disabled={busy}
        onClick={onRefuse}
      >
        {say('refuse')}
      </NewButton>
    </>
  )
}
