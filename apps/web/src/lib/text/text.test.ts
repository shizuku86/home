import { describe, expect, it } from 'vitest'

import { textOf } from './text'

const area = {
  ja: { title: 'ひとりごと', count: '{count}件（{count}）', two: '{a}と{b}' },
} as const

describe('the page text', () => {
  it('gives a text by its key, with the values put in', () => {
    const say = textOf(area)
    expect(say('title')).toBe('ひとりごと')
    expect(say('count', { count: 3 })).toBe('3件（3）')
    expect(say('two', { a: 'A', b: 'B' })).toBe('AとB')
    // @ts-expect-error: no such key
    expect(say('nope')).toBeUndefined()
    // @ts-expect-error: a value is missing
    say('two', { a: 'A' })
  })
})
