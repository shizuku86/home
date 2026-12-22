import { describe, expect, it } from 'vitest'

import { parseTextSize, textScale } from './text-size'

describe('parseTextSize', () => {
  it('reads a size offered', () => {
    expect(parseTextSize('larger')).toBe('larger')
    expect(parseTextSize('small')).toBe('small')
  })

  it('reads anything else as the standard size', () => {
    expect(parseTextSize(undefined)).toBe('standard')
    expect(parseTextSize('huge')).toBe('standard')
    expect(parseTextSize('toString')).toBe('standard')
    expect(parseTextSize(17)).toBe('standard')
  })
})

describe('textScale', () => {
  it('scales from a 15px body', () => {
    expect(textScale('large')).toBe(1)
    expect(textScale('standard')).toBeCloseTo(14 / 15)
  })
})
