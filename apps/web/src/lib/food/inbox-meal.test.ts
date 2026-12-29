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

  it('keeps which meal it was, when it is one known', () => {
    expect(meal([{ name: '納豆' }], { mealKind: 'lunch' })).toMatchObject({
      mealKind: 'lunch',
    })
    expect(meal([{ name: '納豆' }], { mealKind: 'x' })).not.toHaveProperty(
      'mealKind',
    )
  })

  it('keeps the dish a food is in, filled in as any other', () => {
    const read = meal([
      { name: 'ご飯', quantity: 150, unit: 'g' },
      { name: '納豆', quantity: 25, unit: 'g', dish: '納豆汁' },
      { name: '味噌', quantity: 15, unit: 'g', dish: '納豆汁' },
    ])
    expect(read?.items).toMatchObject([
      { name: 'ご飯' },
      { itemId: 'n', quantity: 25, price: 20, dish: '納豆汁' },
      { name: '味噌', quantity: 15, dish: '納豆汁' },
    ])
    expect(read?.items[0]).not.toHaveProperty('dish')
    expect(read?.amount).toBe(20)
  })

  it('scales it to the amount said, and keeps what was said of it', () => {
    const read = meal([
      {
        name: '納豆',
        quantity: 100,
        unit: 'g',
        price: 90,
        nutrients: { energy: 210, salt: null },
        nutrientsFromLabel: true,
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

  it('fills in what was searched, but not over what is registered', () => {
    const searched = {
      name: '納豆',
      quantity: 100,
      unit: 'g',
      nutrients: { energy: 184, calcium: 91 },
      nutrientSource: '日本食品標準成分表',
    }
    const kept = usual('n', { ...natto, nutrientSource: '商品のラベル' })
    expect(meal([searched], {}, [kept])?.items[0]).toMatchObject({
      itemId: 'n',
      quantity: 100,
      nutrients: { energy: 200, protein: 16, calcium: 91 },
      nutrientSource: '商品のラベル、日本食品標準成分表',
    })
    // An amount only assumed gives way to the usual one: half of it here.
    expect(
      meal([{ ...searched, quantityAssumed: true }])?.items[0],
    ).toMatchObject({
      quantity: 50,
      price: 40,
      nutrients: { energy: 100, protein: 8, calcium: 45.5 },
    })
    // Drinks by their ml: 麦茶 is kept as 500 ml.
    expect(
      meal([
        {
          name: '麦茶',
          quantity: 1,
          ml: 200,
          quantityAssumed: true,
          nutrients: { potassium: 12 },
        },
      ])?.items[0],
    ).toMatchObject({ itemId: 't', ml: 500, nutrients: { potassium: 30 } })
  })

  it('does not scale between a pack and 50 g', () => {
    const pack = {
      name: '納豆',
      quantity: 1,
      unit: 'パック',
      quantityAssumed: true,
      nutrients: { energy: 83, calcium: 41 },
    }
    // What is registered stands alone,
    expect(meal([pack])?.items[0]).toMatchObject({
      itemId: 'n',
      quantity: 50,
      nutrients: { energy: 100, protein: 8 },
    })
    expect(meal([pack])?.items[0].nutrients).not.toHaveProperty('calcium')
    // or, with none registered, what was found, for its own amount.
    const bare = usual('n', { ...natto, nutrients: undefined })
    expect(meal([pack], {}, [bare])?.items).toEqual([
      {
        itemId: null,
        name: '納豆',
        quantity: 1,
        unit: 'パック',
        price: 40,
        nutrients: { energy: 83, calcium: 41 },
      },
    ])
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
