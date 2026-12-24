import { Link } from '@tanstack/react-router'
import { Avatar } from '#/components/avatar'
import { Button } from '#/components/ui/button'
import { follow, removeFollower } from '#/lib/follows/follows-api'
import { unfollow } from '#/lib/follows/unfollow'
import type { Person } from '#/lib/shelf/person'
import type { PeopleActions } from './people-actions'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
/** One person: who they are, and the follow actions open to the viewer. */
export function PersonRow({
  person,
  actions: { store, user, persona, busy, run },
}: {
  person: Person
  actions: PeopleActions
}) {
  return (
    <li
      data-testid="person"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <span className="flex min-w-0 flex-1 items-start gap-3">
        <Avatar name={person.name} url={person.iconUrl} />
        <span className="min-w-0">
          <span className="block truncate font-medium">{person.name}</span>
          {person.bio && (
            <span
              className="mt-0.5 line-clamp-2 text-sm whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]"
              data-testid="person-bio"
            >
              {person.bio}
            </span>
          )}
          {person.follower === 'accepted' && (
            <span className="block text-xs text-muted-foreground">
              {say('person-row.span')}
            </span>
          )}
        </span>
      </span>
      <span className="flex shrink-0 flex-wrap gap-2">
        {person.following === 'none' && (
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void run(() => follow(store, user, person, persona))}
          >
            {say('person-row.button')}
          </Button>
        )}
        {person.following === 'asked' && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => unfollow(user, person.id, persona))}
          >
            {say('person-row.button-2')}
          </Button>
        )}
        {person.following === 'accepted' && (
          <>
            <Button size="sm" asChild>
              <Link to="/old/people/$id" params={{ id: person.id }}>
                {say('person-row.link')}
              </Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void run(() => unfollow(user, person.id, persona))}
            >
              {say('person-row.button-3')}
            </Button>
          </>
        )}
        {person.follower === 'accepted' && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(() => removeFollower(user, person.id, persona), true)
            }
          >
            {say('person-row.button-4')}
          </Button>
        )}
      </span>
    </li>
  )
}
