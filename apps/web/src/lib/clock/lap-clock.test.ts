import { describe, expect, it } from 'vitest'

import { lapClock } from './lap-clock'

const minutes = (n: number) => n * 60_000

describe('lapClock', () => {
  it('goes once round in 30 minutes', () => {
    expect(lapClock(0)).toEqual({ text: '0:00', lap: 1, part: 0 })
    expect(lapClock(minutes(15))).toEqual({ text: '15:00', lap: 1, part: 0.5 })
    expect(lapClock(minutes(30))).toEqual({ text: '30:00', lap: 1, part: 1 })
    expect(lapClock(minutes(31) - 1)).toMatchObject({ lap: 1, part: 1 })
  })
  it('is on its second lap from 31, its third from 61', () => {
    expect(lapClock(minutes(31))).toMatchObject({ text: '31:00', lap: 2 })
    expect(lapClock(minutes(31)).part).toBeCloseTo(1 / 30)
    expect(lapClock(minutes(60) + 5000)).toMatchObject({
      text: '1:00:05',
      lap: 2,
      part: 1,
    })
    expect(lapClock(minutes(75))).toEqual({
      text: '1:15:00',
      lap: 3,
      part: 0.5,
    })
  })
  it('is not before 0 when another device is ahead', () => {
    expect(lapClock(-5000).text).toBe('0:00')
  })
})
