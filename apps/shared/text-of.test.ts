import { describe, expect, it } from 'vitest'

import { textIn } from './text-of'

const area = {
  ja: { title: 'ひとりごと', count: '{count}件（{count}）', two: '{a}と{b}' },
} as const

describe('the page text', () => {
  it('gives a text by its key, with the values put in', () => {
    const say = textIn(area, () => 'ja')
    expect(say('title')).toBe('ひとりごと')
    expect(say('count', { count: 3 })).toBe('3件（3）')
    expect(say('two', { a: 'A', b: 'B' })).toBe('AとB')
    // @ts-expect-error: no such key
    expect(say('nope')).toBeUndefined()
    // @ts-expect-error: a value is missing
    say('two', { a: 'A' })
  })

  it('shows the language chosen, and Japanese for a key it lacks', () => {
    let language = 'en'
    const say = textIn(
      { ja: { a: 'あ', b: 'い' }, en: { a: 'A' } } as const,
      () => language,
    )
    expect([say('a'), say('b')]).toEqual(['A', 'い'])
    language = 'fr'
    expect(say('a')).toBe('あ')
  })
})
