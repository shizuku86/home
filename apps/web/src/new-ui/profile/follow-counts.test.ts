import { describe, expect, it } from 'vitest'

import type { Person } from '#/lib/shelf/person'
import { followCounts } from './follow-counts'

const person = (
  id: string,
  following: Person['following'],
  follower: Person['follower'],
): Person => ({ id, name: id, following, follower })

describe('followCounts', () => {
  it('counts accepted follows only', () => {
    expect(
      followCounts([
        person('a', 'accepted', 'accepted'),
        person('b', 'asked', 'accepted'),
        person('c', 'accepted', 'none'),
        person('d', 'none', 'asked'),
      ]),
    ).toEqual({ following: 2, followers: 2 })
  })

  it('counts nothing for no one', () => {
    expect(followCounts([])).toEqual({ following: 0, followers: 0 })
  })
})
