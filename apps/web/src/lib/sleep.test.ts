import { describe, expect, it } from 'vitest'

import { morning, recordedSince, sleepDayStart } from './sleep'

const at = (text: string) => new Date(text)

describe('the sleep day', () => {
  it('begins at the chosen hour, so after midnight is still the last day', () => {
    expect(sleepDayStart(at('2026-12-03T04:59:00'), 5)).toEqual(
      at('2026-12-02T05:00:00'),
    )
    expect(sleepDayStart(at('2026-12-03T05:00:00'), 5)).toEqual(
      at('2026-12-03T05:00:00'),
    )
    expect(sleepDayStart(at('2026-12-03T23:30:00'), 0)).toEqual(
      at('2026-12-03T00:00:00'),
    )
  })

  it('counts a record when either time falls in the day', () => {
    const start = at('2026-12-03T05:00:00')
    const record = (sleptAt: string | null, wokeAt: string | null) => ({
      id: 'r',
      sleptAt: sleptAt && at(sleptAt).toISOString(),
      wokeAt: wokeAt && at(wokeAt).toISOString(),
    })
    expect(
      recordedSince(
        [record('2026-12-02T23:00:00', '2026-12-03T07:00:00')],
        start,
      ),
    ).toBe(true)
    expect(recordedSince([record('2026-12-03T01:00:00', null)], start)).toBe(
      false,
    )
    expect(recordedSince([], start)).toBe(false)
  })

  it('says おはよう first in the morning', () => {
    expect(morning(at('2026-12-03T07:00:00'), 5)).toBe(true)
    expect(morning(at('2026-12-03T22:00:00'), 5)).toBe(false)
    expect(morning(at('2026-12-04T01:00:00'), 5)).toBe(false)
  })
})
