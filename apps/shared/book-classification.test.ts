import { describe, expect, it } from 'vitest'

import { inferGenre } from './book-classification'
import type { GenreClues } from './book-classification'

const none: GenreClues = { cCode: null, ndc: [], labels: [] }

describe('inferGenre', () => {
  it.each([
    // C-codes: target, form, content.
    ['comics form (C0979)', { ...none, cCode: '0979' }, 'manga'],
    [
      'comics content (C0379: form 3, content 79)',
      { ...none, cCode: '0379' },
      'manga',
    ],
    ['picture book form (C8797)', { ...none, cCode: '8797' }, 'picture_book'],
    ['study target (C7037)', { ...none, cCode: '7037' }, 'study'],
    ['Japanese novel (C0193)', { ...none, cCode: '0193' }, 'novel'],
    ['foreign novel (C0097)', { ...none, cCode: '0097' }, 'novel'],
    ['computer science (C3055)', { ...none, cCode: '3055' }, 'technical'],
    ['information science (C3004)', { ...none, cCode: '3004' }, 'technical'],
    ['management (C0034)', { ...none, cCode: '0034' }, 'business'],
    ['practical target (C2077)', { ...none, cCode: '2077' }, 'practical'],
    ['history shinsho (C0221)', { ...none, cCode: '0221' }, 'nonfiction'],
    // NDC from NDL Search.
    ['NDC 726.1 comics', { ...none, ndc: ['726.1'] }, 'manga'],
    ['NDC 726.6 picture book', { ...none, ndc: ['726.6'] }, 'picture_book'],
    ['NDC 913.6 Japanese fiction', { ...none, ndc: ['913.6'] }, 'novel'],
    ['NDC 933.7 English fiction', { ...none, ndc: ['933.7'] }, 'novel'],
    ['NDC 007.64 programming', { ...none, ndc: ['007.64'] }, 'technical'],
    ['NDC 336 management', { ...none, ndc: ['336.1'] }, 'business'],
    ['NDC 596 cooking', { ...none, ndc: ['596'] }, 'practical'],
    ['NDC 259.3 history', { ...none, ndc: ['259.3'] }, 'nonfiction'],
    ['NDC 914.6 essays', { ...none, ndc: ['914.6'] }, 'nonfiction'],
    // Labels.
    [
      'comics label without other clues',
      { ...none, labels: ['マンガワンコミックス'] },
      'manga',
    ],
    [
      'light-novel label beats the novel C-code',
      { ...none, cCode: '0193', labels: ['電撃文庫 ; 3011'] },
      'light_novel',
    ],
  ] as const)('%s', (_, clues, genre) => {
    expect(inferGenre(clues)).toBe(genre)
  })

  it('returns null without any clue', () => {
    expect(inferGenre(none)).toBeNull()
    expect(inferGenre({ ...none, labels: ['新潮文庫'] })).toBeNull()
  })

  it('ignores malformed C-codes', () => {
    expect(inferGenre({ ...none, cCode: '97' })).toBeNull()
  })
})
