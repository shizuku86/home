import { describe, expect, it } from 'vitest'

import { formatRating, parseRatingInput } from './rating'

describe('parseRatingInput', () => {
  it('reads 1.0–5.0 in steps of 0.1, including full-width digits', () => {
    expect(parseRatingInput('3.7')).toBe(3.7)
    expect(parseRatingInput('４')).toBe(4)
    expect(parseRatingInput('３．２')).toBe(3.2)
    expect(parseRatingInput(' 5.0 ')).toBe(5)
  })

  it('rejects values out of range, too precise, or empty', () => {
    for (const text of ['', '0.9', '5.1', '3.25', 'abc'])
      expect(parseRatingInput(text)).toBeNull()
  })

  it('always shows one decimal place', () => {
    expect(formatRating(4)).toBe('4.0')
    expect(formatRating(3.7)).toBe('3.7')
  })
})
