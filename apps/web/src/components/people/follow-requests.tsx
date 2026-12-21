import { Button } from '#/components/ui/button'
import { accept, removeFollower } from '#/lib/follows/follows-api'
import type { Person } from '#/lib/shelf/person'
import type { PeopleActions } from './people-actions'

/** Those who asked to follow: accepted or turned down here. */
export function FollowRequests({
  asking,
  actions: { store, user, persona, busy, run },
}: {
  asking: Person[]
  actions: PeopleActions
}) {
  if (asking.length === 0) return null
  return (
    <section className="mt-8">
      <h2 className="font-semibold">フォローのお願い</h2>
      <ul className="mt-3 divide-y rounded-2xl border">
        {asking.map((person) => (
          <li
            key={person.id}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <span className="min-w-0 truncate">{person.name}</span>
            <span className="flex shrink-0 gap-2">
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  void run(() => accept(store, user, person, persona), true)
                }
              >
                許可する
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(() => removeFollower(user, person.id, persona))
                }
              >
                断る
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
