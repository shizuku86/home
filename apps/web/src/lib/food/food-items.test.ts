import { describe, expect, it } from 'vitest'

import { byDish, eatenAs, mealItemsOf, mealText } from './food-items'
import type { MealItem } from './food-items'

const food = (name: string, dish?: string): MealItem => ({
  itemId: null,
  name,
  quantity: 50,
  unit: 'g',
  price: null,
  ...(dish === undefined ? {} : { dish }),
})

const meal = [
  food('牛肉', 'カレー'),
  food('ご飯'),
  food('玉ねぎ', 'カレー'),
  food('豆腐', '味噌汁'),
]

describe('the dishes of a meal', () => {
  it('are the foods of one name, where the first of them is', () => {
    expect(
      byDish(meal).map(({ dish, items }) => [
        dish,
        items.map(({ name }) => name),
      ]),
    ).toEqual([
      ['カレー', ['牛肉', '玉ねぎ']],
      [undefined, ['ご飯']],
      ['味噌汁', ['豆腐']],
    ])
    // Two foods eaten as they are stay two.
    expect(byDish([food('卵'), food('卵')])).toHaveLength(2)
    expect(mealText({ content: '外で', items: meal })).toBe(
      'カレー（牛肉 50g、玉ねぎ 50g）、ご飯 50g、味噌汁（豆腐 50g）\n外で',
    )
  })

  it('are kept with the foods, and refused without a name', () => {
    expect(mealItemsOf(meal)).toEqual(meal)
    expect(mealItemsOf([{ ...food('牛肉'), dish: ' カレー ' }])).toEqual([
      food('牛肉', 'カレー'),
    ])
    for (const dish of ['', ' ', null, 1, 'x'.repeat(101)])
      expect(mealItemsOf([{ ...food('牛肉'), dish }])).toBeUndefined()
    // Only of the meal it was in.
    expect(eatenAs(food('牛肉', 'カレー'), 10)).not.toHaveProperty('dish')
  })
})
