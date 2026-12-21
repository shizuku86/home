import { PageLoading } from '#/components/loading'
import { useKeyring } from '#/lib/keys/keyring-context'
import type { Store } from '@shizuku86/e2ee'
import { FollowRequests } from './follow-requests'
import { PersonRow } from './person-row'
import { usePeople } from './use-people'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
/** Everyone as `viewer` sees them, those asking to follow first. */
export function PeopleList({
  persona,
  store,
  viewer,
}: {
  /** The added account acted as; undefined for the main one. */
  persona: string | undefined
  store: Store | undefined
  viewer: string
}) {
  const user = useKeyring().authUserId
  const { people, busy, message, run } = usePeople(viewer, persona, store)

  if (!people || !user || !store)
    return <PageLoading label={say('people-list.label')} />
  const actions = { store, user, persona, busy, run }

  return (
    <>
      <FormAlert className="mt-6" message={message} />
      <FollowRequests
        actions={actions}
        asking={people.filter((p) => p.follower === 'asked')}
      />
      <section className="mt-8">
        <ul className="divide-y rounded-2xl border">
          {people.length === 0 && (
            <li className="px-4 py-3 text-sm text-muted-foreground">
              {say('people-list.li')}
            </li>
          )}
          {people.map((person) => (
            <PersonRow key={person.id} actions={actions} person={person} />
          ))}
        </ul>
      </section>
    </>
  )
}
