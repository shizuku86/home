import { describe, expect, it } from 'vitest'

import { morning, openNight, recordedSince, sleepDayStart } from './sleep'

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
    // A time typed for a later day does not count for today.
    expect(recordedSince([record(null, '2026-12-05T07:00:00')], start)).toBe(
      false,
    )
    expect(recordedSince([record(null, '2026-12-04T04:59:00')], start)).toBe(
      true,
    )
  })

  it('says おはよう first in the morning', () => {
    expect(morning(at('2026-12-03T07:00:00'), 5)).toBe(true)
    expect(morning(at('2026-12-03T22:00:00'), 5)).toBe(false)
    expect(morning(at('2026-12-04T01:00:00'), 5)).toBe(false)
  })

  it('finds the night still open, not only the newest record', () => {
    const now = at('2026-12-03T07:00:00')
    const night = {
      id: 'night',
      sleptAt: at('2026-12-02T23:00:00').toISOString(),
      wokeAt: null,
    }
    const typed = {
      id: 'typed',
      sleptAt: null,
      wokeAt: at('2026-12-03T06:00:00').toISOString(),
    }
    const old = {
      id: 'old',
      sleptAt: at('2026-12-01T23:00:00').toISOString(),
      wokeAt: null,
    }
    expect(openNight([typed, night, old], now)?.id).toBe('night')
    expect(openNight([old], now)).toBeUndefined()
  })
})
