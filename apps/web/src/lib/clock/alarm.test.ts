import { describe, expect, it } from 'vitest'

import { atTime, lastRing, nextDate, nextRing } from './alarm'
import type { Alarm } from './alarm'
import cases from '../../../../shared/clock-alarm-cases.json'

const local = (y: number, mo: number, d: number, h = 0, mi = 0) =>
  new Date(y, mo - 1, d, h, mi).getTime()

const alarm = (patch: Partial<Alarm>): Alarm => ({
  id: 'a',
  time: '07:00',
  days: [],
  date: null,
  name: '',
  sound: 'bell',
  snoozeMinutes: 5,
  on: true,
  since: 0,
  ...patch,
})

describe('alarm times', () => {
  // 2026-12-12 is a Saturday.
  it('repeats on the chosen days', () => {
    const weekdays = alarm({ days: [1, 2, 3, 4, 5] })
    expect(nextRing(weekdays, local(2026, 12, 12, 8))).toBe(
      local(2026, 12, 14, 7),
    )
    expect(lastRing(weekdays, local(2026, 12, 14, 7, 3))).toBe(
      local(2026, 12, 14, 7),
    )
    expect(lastRing(weekdays, local(2026, 12, 13, 9))).toBeUndefined()
  })

  it('rings once on its date', () => {
    const once = alarm({ date: '2026-12-13' })
    expect(nextRing(once, local(2026, 12, 12, 23))).toBe(local(2026, 12, 13, 7))
    expect(nextRing(once, local(2026, 12, 13, 8))).toBeUndefined()
    expect(lastRing(once, local(2026, 12, 13, 7, 5))).toBe(
      local(2026, 12, 13, 7),
    )
  })

  it('does not ring before it was made or changed, nor when off', () => {
    const daily = alarm({ days: [0, 1, 2, 3, 4, 5, 6] })
    expect(
      lastRing(
        { ...daily, since: local(2026, 12, 12, 7, 1) },
        local(2026, 12, 12, 7, 2),
      ),
    ).toBeUndefined()
    expect(nextRing({ ...daily, on: false }, 0)).toBeUndefined()
  })

  it('finds a one-time alarm days later, to tell it as missed', () => {
    const once = alarm({ date: '2026-12-13', since: local(2026, 12, 12) })
    expect(lastRing(once, local(2026, 12, 20, 9))).toBe(local(2026, 12, 13, 7))
    expect(lastRing(once, local(2026, 12, 13, 6))).toBeUndefined()
  })

  it('sets a one-time alarm for today, or tomorrow once past', () => {
    expect(nextDate('07:00', new Date(local(2026, 12, 12, 6)))).toBe(
      '2026-12-12',
    )
    expect(nextDate('07:00', new Date(local(2026, 12, 31, 7)))).toBe(
      '2027-01-01',
    )
  })

  it('reads the time on the day given', () => {
    expect(atTime(new Date(local(2026, 12, 12, 15)), '06:45').getTime()).toBe(
      local(2026, 12, 12, 6, 45),
    )
  })
})

interface SharedCase {
  name: string
  alarm: Partial<Omit<Alarm, 'since'>> & { since?: string }
  now: string
  last: string | null
  next: string | null
}

/** `2026-12-14T07:00` on this device's clock, in ms. */
const wall = (text: string) => {
  const [y, mo, d, h, mi] = text.split(/[-T:]/).map(Number)
  return local(y, mo, d, h, mi)
}

describe('the cases the Windows app also passes', () => {
  for (const c of (cases as { cases: SharedCase[] }).cases)
    it(c.name, () => {
      const { since, ...rest } = c.alarm
      const a = alarm({ ...rest, since: since ? wall(since) : 0 })
      const now = wall(c.now)
      expect(lastRing(a, now)).toBe(c.last === null ? undefined : wall(c.last))
      expect(nextRing(a, now)).toBe(c.next === null ? undefined : wall(c.next))
    })
})
