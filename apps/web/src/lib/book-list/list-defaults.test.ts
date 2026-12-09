import { describe, expect, it } from 'vitest'

import { listDefaultsChange } from '../sealed-library/list-defaults-change'
import {
  fallbackListDefaults,
  listDefaultsOf,
} from '../../../../shared/list-view'

describe('listDefaultsOf', () => {
  it('reads valid defaults', () => {
    expect(
      listDefaultsOf({ sort: 'title', group: 'series', layout: 'table' }),
    ).toEqual({ sort: 'title', group: 'series', layout: 'table' })
  })

  it('refuses anything else', () => {
    for (const value of [
      undefined,
      null,
      'cover',
      { sort: 'title', group: 'series' },
      { sort: 'nope', group: 'series', layout: 'table' },
      { sort: 'toString', group: 'series', layout: 'table' },
      { sort: 'title', group: 'shelf', layout: 'table' },
      { sort: 'title', group: 'book', layout: 'list' },
    ])
      expect(listDefaultsOf(value)).toBeUndefined()
  })

  it('shows books one by one, as covers, until the user chooses', () => {
    expect(fallbackListDefaults).toEqual({
      sort: 'series',
      group: 'book',
      layout: 'cover',
    })
  })
})

describe('listDefaultsChange', () => {
  const chosen = { sort: 'title', group: 'series', layout: 'table' } as const

  it('keeps the books and magazines apart', () => {
    const vault = {
      schema: 1,
      listDefaults: { magazines: fallbackListDefaults },
    }
    const next = listDefaultsChange('books', chosen)(structuredClone(vault))
    expect(next).toMatchObject({
      listDefaults: { books: chosen, magazines: fallbackListDefaults },
    })
  })

  it('writes nothing when they are already kept', () => {
    const vault = { schema: 1, listDefaults: { books: { ...chosen } } }
    expect(listDefaultsChange('books', chosen)(vault)).toBeUndefined()
  })

  it('replaces defaults that are no longer valid', () => {
    const vault = { schema: 1, listDefaults: { books: { sort: 'gone' } } }
    expect(listDefaultsChange('books', chosen)(vault)).toMatchObject({
      listDefaults: { books: chosen },
    })
  })
})
