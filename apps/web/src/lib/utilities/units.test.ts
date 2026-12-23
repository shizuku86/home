import { describe, expect, it } from 'vitest'

import { convert, formatNumber, numberOf } from './units'
import type { Measure, Unit } from './units'

describe('convert', () => {
  it.each<[Measure, number, Unit, Unit, string]>([
    ['length', 1, 'inch', 'cm', '2.54'],
    ['length', 1, 'mile', 'km', '1.609344'],
    ['weight', 1, 'pound', 'g', '453.59237'],
    ['area', 1, 'tsubo', 'm2', '3.305785124'],
    ['volume', 1, 'sho', 'go', '10'],
    ['volume', 1, 'go', 'ml', '180.3906837'],
    ['temperature', 0, 'celsius', 'fahrenheit', '32'],
    ['temperature', 0, 'fahrenheit', 'celsius', '-17.77777778'],
    ['temperature', 32, 'fahrenheit', 'celsius', '0'],
    ['temperature', -40, 'celsius', 'fahrenheit', '-40'],
    ['speed', 36, 'kmh', 'mps', '10'],
    ['data', 1, 'gib', 'mib', '1,024'],
    ['length', 1, 'mm', 'mile', '6.213711922e-7'],
  ])('%s %d %s in %s', (measure, value, from, to, text) => {
    expect(formatNumber(convert(measure, value, from, to), 'ja')).toBe(text)
  })
})

describe('numberOf', () => {
  it.each([
    ['1,234.5', 1234.5],
    ['１２．５', 12.5],
    ['−3', -3],
    ['.5', 0.5],
    ['0', 0],
    [' 5 ', 5],
    ['1,2', undefined],
    ['1 2', undefined],
    ['1.2,3', undefined],
    ['1234,567', undefined],
    ['1,2345', undefined],
    ['1,234,5678', undefined],
    ['1,234,567', 1234567],
    ['5.', 5],
    ['', undefined],
    ['12a', undefined],
    ['0x10', undefined],
    ['1e5', undefined],
  ])('%s', (text, value) => {
    expect(numberOf(text)).toBe(value)
  })
})
