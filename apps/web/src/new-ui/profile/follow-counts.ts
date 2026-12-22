import type { Person } from '#/lib/shelf/person'

/** How many one follows and is followed by, counting accepted ones only. */
export function followCounts(people: Person[]) {
  return {
    following: people.filter((p) => p.following === 'accepted').length,
    followers: people.filter((p) => p.follower === 'accepted').length,
  }
}
