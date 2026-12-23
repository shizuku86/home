import { expect, it } from 'vitest'

import { countText } from './count-text'

it('counts letters as people see them', () => {
  expect(countText('')).toEqual({
    letters: 0,
    withoutSpaces: 0,
    lines: 0,
    bytes: 0,
  })
  expect(countText('あ い\r\n👨‍👩‍👧か\u3099')).toMatchObject({
    letters: 5,
    withoutSpaces: 4,
    lines: 2,
  })
  expect(countText('a\n')).toMatchObject({ letters: 1, lines: 2, bytes: 2 })
})
