import { describe, expect, it } from 'vitest'

import type { FoodItem } from './food-items'
import { mealFromInbox } from './inbox-meal'

const usual = (id: string, fields: Partial<FoodItem>): FoodItem => ({
  id,
  name: id,
  quantity: 1,
  unit: '',
  price: null,
  createdAt: '',
  updatedAt: '',
  ...fields,
})

const natto = usual('n', {
  name: '納豆',
  quantity: 50,
  unit: 'g',
  price: 40,
  nutrients: { energy: 100, protein: 8 },
})
const tea = usual('t', { name: '麦茶', ml: 500, price: 100 })

const meal = (foods: object[], more: object = {}, usuals = [natto, tea]) =>
  mealFromInbox({ recordedOn: '2026-12-28', foods, ...more }, usuals)

describe('mealFromInbox', () => {
  it('fills in a usual food of the same name', () => {
    expect(meal([{ name: ' 納豆' }], { note: '昼食' })).toEqual({
      content: '昼食',
      amount: 40,
      recordedOn: '2026-12-28',
      items: [
        {
          itemId: 'n',
          name: '納豆',
          quantity: 50,
          unit: 'g',
          price: 40,
          nutrients: { energy: 100, protein: 8 },
        },
      ],
    })
  })

  it('scales it to the amount said, and keeps what was said of it', () => {
    const read = meal([
      {
        name: '納豆',
        quantity: 100,
        unit: 'g',
        price: 90,
        nutrients: { energy: 210, salt: null },
      },
    ])
    expect(read?.items[0]).toMatchObject({
      quantity: 100,
      price: 90,
      nutrients: { energy: 210, protein: 16 },
    })
    expect(read?.items[0].nutrients).not.toHaveProperty('salt')
    expect(read?.amount).toBe(90)
  })

  it('does not take 2 packs for 2 g, nor 500 ml for 500 bottles', () => {
    expect(
      meal([
        { name: '納豆', quantity: 2, unit: 'パック' },
        { name: '納豆', quantity: 2 },
        { name: '麦茶', quantity: 500, unit: 'ml' },
        { name: '麦茶', ml: 600 },
      ])?.items,
    ).toEqual([
      { itemId: null, name: '納豆', quantity: 2, unit: 'パック', price: null },
      { itemId: null, name: '納豆', quantity: 2, unit: '', price: null },
      { itemId: null, name: '麦茶', quantity: 500, unit: 'ml', price: null },
      {
        itemId: null,
        name: '麦茶',
        quantity: 1,
        unit: '',
        price: null,
        ml: 600,
      },
    ])
  })

  it('counts a usual drink, and does not choose between two of a name', () => {
    expect(meal([{ name: '麦茶', quantity: 2, unit: '本' }])).toMatchObject({
      amount: 200,
      items: [{ itemId: 't', quantity: 2, ml: 500, price: 200 }],
    })
    const big = usual('b', { name: '麦茶', ml: 600 })
    expect(meal([{ name: '麦茶' }], {}, [tea, big])).toMatchObject({
      content: '麦茶',
      items: [],
    })
    expect(meal([{ name: '麦茶', ml: 600 }], {}, [tea, big])).toMatchObject({
      items: [{ itemId: 'b' }],
    })
  })

  it('keeps a food of unknown amount in words, or as one serving', () => {
    expect(
      meal(
        [{ name: 'カレー' }, { name: 'サラダ' }, { name: '定食', price: 800 }],
        { note: '昼食' },
      ),
    ).toEqual({
      content: 'カレー、サラダ\n昼食',
      amount: 800,
      recordedOn: '2026-12-28',
      items: [
        { itemId: null, name: '定食', quantity: 1, unit: '食', price: 800 },
      ],
    })
  })

  it('takes the price of the whole meal over its foods', () => {
    expect(meal([{ name: '納豆' }], { price: 0 })?.amount).toBe(0)
    expect(meal([{ name: '納豆' }], { price: 500 })?.amount).toBe(500)
    expect(meal([{ name: '納豆' }], { price: null })?.amount).toBe(40)
  })

  it('keeps foods that do not fit a record as words, and refuses no meal', () => {
    expect(
      meal([{ name: '納豆', quantity: 100_000, unit: 'g', price: 1.5 }]),
    ).toMatchObject({ content: '納豆', items: [], amount: 0 })
    expect(mealFromInbox(null, [])).toBeUndefined()
    expect(mealFromInbox({ foods: 'x' }, [])).toBeUndefined()
  })
})
