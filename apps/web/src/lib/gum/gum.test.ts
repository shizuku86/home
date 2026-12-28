import { describe, expect, it } from 'vitest'

import { gumClock, gumState } from './gum'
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

describe('gumClock', () => {
  const at = (ms: number) => gumClock(noon, noon + ms)
  it('goes once round in 30 minutes', () => {
    expect(at(0)).toEqual({ text: '0:00', lap: 1, part: 0 })
    expect(at(minutes(15) + 5000)).toMatchObject({ text: '15:05', lap: 1 })
    expect(at(minutes(15)).part).toBe(0.5)
    expect(at(minutes(30))).toEqual({ text: '30:00', lap: 1, part: 1 })
    expect(at(minutes(31) - 1)).toMatchObject({ lap: 1, part: 1 })
  })
  it('is on its second lap from 31, and goes no further than 59', () => {
    expect(at(minutes(31))).toMatchObject({ text: '31:00', lap: 2 })
    expect(at(minutes(31)).part).toBeCloseTo(1 / 30)
    expect(at(minutes(45)).part).toBe(0.5)
    expect(at(minutes(90)).text).toBe('59:59')
  })
  it('is not before 0 when another device is ahead', () => {
    expect(at(-5000).text).toBe('0:00')
  })
})
