import { describe, expect, it } from 'vitest'

import { dailyNutrients, isPartial, scaleOf } from './daily-nutrients'
import type { MealItem } from './food-items'

const food = (nutrients?: MealItem['nutrients']): MealItem => ({
  itemId: null,
  name: 'x',
  quantity: 1,
  unit: '',
  price: null,
  nutrients,
})

describe('dailyNutrients', () => {
  it('leaves out a gum nobody wrote the nutrients of', () => {
    const gum = { recordedOn: '2027-01-01', gum: {} }
    const meal = { recordedOn: '2027-01-01', items: [food({ energy: 50 })] }
    const eaten = (more: object) =>
      dailyNutrients([meal, { ...gum, ...more }], '2027-01-01', 1)[0]
    expect(eaten({ items: [food()] })).toMatchObject({ foods: 1 })
    expect(eaten({ items: [food({ energy: 5 })] })).toMatchObject({
      foods: 2,
      total: { energy: 55 },
    })
  })

  it('adds up each day, and says how many of its foods are known', () => {
    const days = dailyNutrients(
      [
        {
          recordedOn: '2027-01-01',
          items: [food({ energy: 100.1, salt: 0 }), food({ energy: 200.2 })],
        },
        { recordedOn: '2027-01-01', items: [food({ energy: 50 })] },
        { recordedOn: '2026-12-31', items: [food()] },
        // In words alone.
        { recordedOn: '2026-12-31' },
        { recordedOn: '2026-12-20', items: [food({ energy: 9 })] },
      ],
      '2027-01-01',
      3,
    )
    expect(days).toEqual([
      { day: '2026-12-30', foods: 0, total: {}, known: {} },
      { day: '2026-12-31', foods: 2, total: {}, known: {} },
      {
        day: '2027-01-01',
        foods: 3,
        total: { energy: 350.3, salt: 0 },
        known: { energy: 3, salt: 1 },
      },
    ])
    expect(isPartial(days[2], 'energy')).toBe(false)
    expect(isPartial(days[2], 'salt')).toBe(true)
    expect(isPartial(days[0], 'energy')).toBe(false)
  })
})

describe('scaleOf', () => {
  it('ends on a round number at or above the most', () => {
    expect(scaleOf(1930)).toEqual({
      max: 2000,
      ticks: [0, 500, 1000, 1500, 2000],
    })
    expect(scaleOf(0.3).ticks).toEqual([0, 0.1, 0.2, 0.3])
    expect(scaleOf(0)).toEqual({ max: 1, ticks: [0, 1] })
    for (const value of [0.001, 0.7, 3, 8, 41, 99, 100, 101, 65_432, 3e6]) {
      const { max, ticks } = scaleOf(value)
      expect(max).toBeGreaterThanOrEqual(value)
      expect(max).toBeLessThan(value * 2)
      expect(ticks.length).toBeLessThanOrEqual(5)
      expect(ticks.at(-1)).toBeCloseTo(max)
    }
  })
})
