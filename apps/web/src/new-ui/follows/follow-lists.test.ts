import { describe, expect, it } from 'vitest'

import type { Person, Relation } from '#/lib/shelf/person'
import { nobodyShown, shownPeople } from './follow-lists'

const person = (
  id: string,
  following: Relation,
  follower: Relation,
): Person => ({ id, name: id, following, follower })

describe('shownPeople', () => {
  const people = [
    person('a', 'accepted', 'none'),
    person('b', 'asked', 'accepted'),
    person('c', 'none', 'asked'),
    person('d', 'none', 'none'),
  ]

  it('parts those accepted from those waiting, for each list', () => {
    expect(shownPeople(nobodyShown, people, 'following')).toEqual({
      waiting: ['b'],
      listed: ['a'],
    })
    expect(shownPeople(nobodyShown, people, 'followers')).toEqual({
      waiting: ['c'],
      listed: ['b'],
    })
  })

  it('keeps everyone shown where they were, and adds newcomers', () => {
    const before = shownPeople(nobodyShown, people, 'followers')
    const after = [
      person('a', 'accepted', 'asked'),
      person('b', 'asked', 'none'),
      person('c', 'none', 'accepted'),
      person('d', 'none', 'accepted'),
    ]
    expect(shownPeople(before, after, 'followers')).toEqual({
      waiting: ['c', 'a'],
      listed: ['b', 'd'],
    })
  })
})
