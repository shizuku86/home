import { describe, expect, it } from 'vitest'

import { gumClock, gumSpan, gumState } from './gum'
import type { GumMeal } from './gum'

const noon = Date.parse('2026-12-29T03:00:00Z')
const minutes = (n: number) => n * 60_000
const day = '2026-12-29'

const gum = (id: string, at: number, more: Partial<GumMeal> = {}): GumMeal => ({
  id,
  gum: {},
  recordedOn: day,
  createdAt: new Date(noon + minutes(at)).toISOString(),
  ...more,
})

describe('gumState', () => {
  it('has none, whatever else was eaten', () => {
    expect(gumState([gum('a', 0, { gum: undefined })], day, noon)).toEqual({
      today: [],
      count: 0,
    })
  })

  it('is chewed until it is ended', () => {
    const open = gumState([gum('a', 0)], day, noon + minutes(20))
    expect(open.chewing?.id).toBe('a')
    expect(open.today[0].minutes).toBeUndefined()
    const ended = gumState(
      [gum('a', 0, { gum: { endedAt: noon + minutes(20) } })],
      day,
      noon + minutes(21),
    )
    expect(ended.chewing).toBeUndefined()
    expect(ended.today[0].minutes).toBe(20)
  })

  it('ends with the next one, in whatever order they are read', () => {
    const state = gumState([gum('b', 12), gum('a', 0)], day, noon + minutes(13))
    expect(state.chewing?.id).toBe('b')
    expect(state.today.map((one) => one.minutes)).toEqual([12, undefined])
    expect(state.count).toBe(2)
  })

  it('stops at an hour, how long it was not known', () => {
    const at = (ms: number) => gumState([gum('a', 0)], day, noon + ms)
    expect(at(minutes(60) - 1).chewing?.id).toBe('a')
    expect(at(minutes(60)).chewing).toBeUndefined()
    expect(at(minutes(60)).today[0].minutes).toBeUndefined()
  })

  it('a later one a long time after does not say how long it was', () => {
    const state = gumState([gum('a', 0), gum('b', 300)], day, noon)
    expect(state.today[0].minutes).toBeUndefined()
  })

  it('goes on over the end of the day, counted on its own', () => {
    const state = gumState([gum('a', 0)], '2026-12-30', noon + minutes(5))
    expect(state.chewing?.id).toBe('a')
    expect(state.count).toBe(0)
  })

  it('counts the pieces of an edited record', () => {
    const items = [
      { itemId: null, name: 'ガム', quantity: 2, unit: '個', price: null },
    ]
    expect(gumState([gum('a', 0, { items })], day, noon).count).toBe(2)
  })
})

describe('gumSpan', () => {
  const pieces = (...times: [number, number?][]) => ({
    gum: {
      pieces: times.map(([from, to]) => ({
        startedAt: noon + minutes(from),
        ...(to === undefined ? {} : { endedAt: noon + minutes(to) }),
      })),
    },
  })

  it('is from the first piece to the last, the time between left out', () => {
    const meal = gum('a', 0, pieces([0], [20, 40], [50, 65]))
    expect(gumSpan(meal, [meal], noon + minutes(70))).toEqual({
      since: noon,
      until: noon + minutes(65),
      minutes: 55,
      chewing: false,
    })
    expect(gumState([meal], day, noon).today.map((one) => one.minutes)).toEqual(
      [20, 20, 15],
    )
  })

  it('adds the seconds up before they are made minutes', () => {
    const meal = gum('a', 0, pieces([0, 11 / 6], [5, 5 + 11 / 6]))
    expect(gumSpan(meal, [meal], noon + minutes(9))?.minutes).toBe(3)
  })

  it('takes nothing off for one ended by a clock behind', () => {
    const meal = gum('a', 0, pieces([0, 10], [20, 15]))
    expect(gumSpan(meal, [meal], noon + minutes(30))?.minutes).toBe(10)
  })

  it('has no end while chewed, nor when it was never said', () => {
    const meal = gum('a', 0, pieces([0, 20], [30]))
    const at = (n: number) => gumSpan(meal, [meal], noon + minutes(n))
    expect(at(40)).toEqual({ since: noon, chewing: true })
    expect(at(95)).toEqual({ since: noon, chewing: false })
  })

  it('ends with the next record, and is none of what is no gum', () => {
    const [a, b] = [gum('a', 0), gum('b', 12)]
    expect(gumSpan(a, [b, a], noon + minutes(13))).toMatchObject({
      until: noon + minutes(12),
      minutes: 12,
    })
    const other = gum('c', 0, { gum: undefined })
    expect(gumSpan(other, [other], noon)).toBeUndefined()
  })
})

describe('gumClock', () => {
  it('goes no further than 59 minutes', () => {
    expect(gumClock(noon, noon + minutes(35)).text).toBe('35:00')
    expect(gumClock(noon, noon + minutes(90)).text).toBe('59:59')
  })
})
