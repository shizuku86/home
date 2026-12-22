import { describe, expect, it } from 'vitest'

import { dayOf, daysBetween, moveDay } from './dates'
import type { DateUnit } from './dates'

const day = (text: string) => dayOf(text) ?? new Date(NaN)

describe('the days', () => {
  it('counts from one to another', () => {
    expect(daysBetween(day('2026-12-23'), day('2027-01-01'))).toBe(9)
    expect(daysBetween(day('2028-02-28'), day('2028-03-01'))).toBe(2)
    expect(daysBetween(day('2026-12-23'), day('2026-12-23'))).toBe(0)
    expect(daysBetween(day('2026-12-23'), day('2026-12-20'))).toBe(-3)
  })

  it('knows what is no day', () => {
    expect(dayOf('')).toBeUndefined()
    expect(dayOf('2026-02-31')).toBeUndefined()
    expect(dayOf('2026-13-01')).toBeUndefined()
  })

  it.each<[string, number, DateUnit, string | undefined]>([
    ['2026-12-23', 100, 'day', '2027-04-02'],
    ['2026-12-23', -2, 'week', '2026-12-09'],
    ['2026-01-31', 1, 'month', '2026-02-28'],
    ['2026-01-31', -2, 'month', '2025-11-30'],
    ['2028-02-29', 1, 'year', '2029-02-28'],
    ['2026-12-23', 0, 'month', '2026-12-23'],
    ['2026-12-23', 99999, 'year', undefined],
    ['2026-12-23', -9999, 'year', undefined],
  ])('%s and %d %s', (from, amount, unit, to) => {
    expect(moveDay(day(from), amount, unit)?.toISOString().slice(0, 10)).toBe(
      to,
    )
  })
})
