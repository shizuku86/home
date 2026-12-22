import type { Person } from '#/lib/shelf/person'

/** The two lists, in the order of their tabs (Twitter's). */
export const followLists = ['followers', 'following'] as const

export type FollowList = (typeof followLists)[number]

/** Whom a list shows, by ID: those not accepted yet, and the list itself. */
export interface ShownPeople {
  waiting: string[]
  listed: string[]
}

export const nobodyShown: ShownPeople = { waiting: [], listed: [] }

/**
 * Whom `list` shows now, given whom it showed before. Nobody shown leaves
 * or moves until the list is opened again, whatever became of them: the
 * rows stay put, so a second press never lands on the next person's button.
 */
export function shownPeople(
  before: ShownPeople,
  people: Person[],
  list: FollowList,
): ShownPeople {
  const relation = (person: Person) =>
    list === 'followers' ? person.follower : person.following
  const known = new Set([...before.waiting, ...before.listed])
  const added = people.filter((person) => !known.has(person.id))
  const idsOf = (status: Person['follower']) =>
    added.filter((p) => relation(p) === status).map((p) => p.id)
  return {
    waiting: [...before.waiting, ...idsOf('asked')],
    listed: [...before.listed, ...idsOf('accepted')],
  }
}
