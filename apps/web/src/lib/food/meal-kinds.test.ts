import { describe, expect, it } from 'vitest'

import { fieldsOf } from './food-fields'
import { foodViewOf } from './food-view'
import { inDayOrder, kindFromWords, mealKindAt } from './meal-kinds'

const stored = {
  schema: 1 as const,
  content: '昼食',
  amount: 0,
  recordedOn: '2026-12-28',
  photos: [],
  createdAt: 1,
  updatedAt: 1,
}

describe('meal kinds', () => {
  it('goes by the time of day', () => {
    const at = (hour: number) => mealKindAt(new Date(2026, 11, 28, hour))
    expect([0, 3, 4, 9, 10, 14, 15, 16, 17, 21, 22, 23].map(at)).toEqual([
      'lateNight',
      'lateNight',
      'breakfast',
      'breakfast',
      'lunch',
      'lunch',
      'snack',
      'snack',
      'dinner',
      'dinner',
      'lateNight',
      'lateNight',
    ])
  })

  it('orders a day, those of no kind last', () => {
    expect(
      inDayOrder([
        {},
        { mealKind: 'lateNight' as const },
        { mealKind: 'breakfast' as const },
        { mealKind: 'dinner' as const },
      ]).map((meal) => meal.mealKind),
    ).toEqual(['breakfast', 'dinner', 'lateNight', undefined])
  })

  it('reads a kind written as a line of its own, and no other', () => {
    expect(kindFromWords('カレー\n昼食')).toEqual({
      content: 'カレー',
      mealKind: 'lunch',
    })
    expect(kindFromWords('昼食のカレー')).toEqual({ content: '昼食のカレー' })
  })

  it('shows the kind of a record, unless nothing would be left of it', () => {
    const item = {
      itemId: null,
      name: '納豆',
      quantity: 1,
      unit: '個',
      price: null,
    }
    expect(foodViewOf('a', { ...stored, items: [item] }, false)).toMatchObject({
      content: '',
      mealKind: 'lunch',
    })
    expect(foodViewOf('a', stored, false)).toMatchObject({
      content: '昼食',
      mealKind: 'lunch',
    })
    // One chosen goes before one written.
    expect(
      foodViewOf('a', { ...stored, mealKind: 'dinner' }, false),
    ).toMatchObject({ content: '昼食', mealKind: 'dinner' })
    expect(foodViewOf('a', stored, true)).not.toHaveProperty('mealKind')
  })

  it('is kept when known, and refused when it is none', () => {
    const body = { content: 'x', amount: 0, recordedOn: '2026-12-28' }
    expect(fieldsOf(false, { ...body, mealKind: 'snack' }, false)).toEqual({
      ...body,
      mealKind: 'snack',
    })
    expect(fieldsOf(false, body, false)).toEqual(body)
    expect(
      fieldsOf(false, { ...body, mealKind: 'brunch' }, false),
    ).toBeUndefined()
  })
})
