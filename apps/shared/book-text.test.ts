import { describe, expect, it } from 'vitest'

import {
  normalizeBookText,
  normalizePublishedDate,
  normalizePublisher,
  normalizeTitleText,
} from './book-text'

describe('normalizePublishedDate', () => {
  it.each([
    ['200306', '2003-06'],
    ['20030615', '2003-06-15'],
    ['20030600', '2003-06'],
    ['200300', '2003'],
    ['2003.6', '2003-06'],
    ['2003年6月15日', '2003-06-15'],
    ['2003年06月', '2003-06'],
    ['2003-06-15T00:00:00Z', '2003-06-15'],
    ['2003', '2003'],
    ['平成15年', '平成15年'],
    ['', null],
  ])('%s → %s', (input, expected) => {
    expect(normalizePublishedDate(input)).toBe(expected)
  })
})

describe('normalizeBookText', () => {
  it('collapses whitespace and strips stray separators', () => {
    expect(normalizeBookText('  新潮社， ')).toBe('新潮社')
    expect(normalizeBookText('吾輩は　猫である')).toBe('吾輩は 猫である')
    expect(normalizeBookText('   ')).toBeNull()
    expect(normalizeBookText(null)).toBeNull()
  })

  it('keeps symbols that can be part of a name', () => {
    expect(normalizeBookText('/dev/null入門')).toBe('/dev/null入門')
    expect(normalizeBookText('ハロー・')).toBe('ハロー・')
    expect(normalizeBookText('：序章')).toBe('：序章')
  })
})

describe('normalizeTitleText', () => {
  it('only tidies whitespace, keeping edge commas and semicolons', () => {
    expect(normalizeTitleText('  ;SELECT入門  ')).toBe(';SELECT入門')
    expect(normalizeTitleText('それでも、')).toBe('それでも、')
    expect(normalizeTitleText(',')).toBe(',')
    expect(normalizeTitleText('吾輩は　猫である')).toBe('吾輩は 猫である')
    expect(normalizeTitleText(' 　 ')).toBeNull()
  })
})

describe('normalizePublisher', () => {
  it.each([
    ['ＫＡＤＯＫＡＷＡ', 'KADOKAWA'],
    ['株式会社KADOKAWA', 'KADOKAWA'],
    ['角川グループパブリッシング', 'KADOKAWA'],
    ['角川グループホールディングス', 'KADOKAWA'],
    ['集英社', '集英社'],
    ['  ', null],
  ])('%s → %s', (input, expected) => {
    expect(normalizePublisher(input)).toBe(expected)
  })
})
