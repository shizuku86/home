import { Link } from '@tanstack/react-router'

import { Avatar } from '#/components/avatar'
import type { Person } from '#/lib/shelf/person'

import { textOf } from '#/lib/text/text'
import newFollowsText from '#/text/new-follows.gen'

const say = textOf(newFollowsText)

/**
 * One person as Twitter's lists show them: the icon, the name, the ID and
 * whether they follow back, the self-introduction, and on the right what
 * can be done (`children`). The name of someone who accepted opens their
 * shelf.
 */
export function FollowRow({
  person,
  note,
  children,
}: {
  person: Person
  /** What became of them while the list is open. */
  note?: string
  children: React.ReactNode
}) {
  return (
    <li
      data-testid="follow-row"
      className="flex items-start gap-3 px-4 py-3 hover:bg-n-surface"
    >
      <Avatar
        name={person.name}
        url={person.iconUrl}
        className="bg-n-line text-n-muted"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 leading-tight">
            {person.following === 'accepted' ? (
              <Link
                to="/old/people/$id"
                params={{ id: person.id }}
                className="block truncate font-bold hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent"
              >
                {person.name}
              </Link>
            ) : (
              <span className="block truncate font-bold">{person.name}</span>
            )}
            <span className="flex flex-wrap items-center gap-x-1 text-n-muted">
              {person.handle && (
                <span className="truncate">
                  {say('handle', { handle: person.handle })}
                </span>
              )}
              {person.follower === 'accepted' && (
                <span className="shrink-0 rounded bg-n-line px-1 py-0.5 text-n-xs">
                  {say('follows-you')}
                </span>
              )}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">{children}</div>
        </div>
        {person.bio && (
          <p className="mt-1 line-clamp-3 leading-[1.6] whitespace-pre-line [overflow-wrap:anywhere]">
            {person.bio}
          </p>
        )}
        {note && (
          <p role="status" className="mt-1 text-n-sm text-n-muted">
            {note}
          </p>
        )}
      </div>
    </li>
  )
}
