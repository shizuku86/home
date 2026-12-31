import { describe, expect, it } from 'vitest'
import { loadSodium } from '@shizuku86/e2ee'

import { moveFoodInbox } from './food-inbox'
import type { FoodInbox, InboxItem } from './food-inbox'
import type { FoodItem } from './food-items'
import { RecordRefused } from '../sealed-records/record-refused'

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

async function setUp() {
  const sodium = await loadSodium()
  const mine = sodium.crypto_box_keypair()
  const other = sodium.crypto_box_keypair()
  const waiting: InboxItem[] = []
  const put = (id: string, body: unknown, to = mine.publicKey) =>
    waiting.push({
      id,
      keyVersion: 1,
      createdAt: waiting.length,
      sealed: base64url(
        sodium.crypto_box_seal(
          new TextEncoder().encode(JSON.stringify(body)),
          to,
        ),
      ),
    })
  const inbox: FoodInbox = {
    list: async () => [...waiting],
    remove: async (id) => {
      waiting.splice(
        waiting.findIndex((item) => item.id === id),
        1,
      )
    },
    open: (sealed) =>
      sodium.crypto_box_seal_open(sealed, mine.publicKey, mine.privateKey),
  }
  const added: [string, unknown][] = []
  const items = {
    add: async (id: string, fields: unknown) => {
      added.push([id, fields])
      return undefined as never
    },
    list: async () => [] as FoodItem[],
  }
  const meals: [string, unknown][] = []
  const addMeal = async (id: string, meal: object) => {
    meals.push([id, meal])
  }
  return { put, inbox, items, added, waiting, other, meals, addMeal }
}

describe('moveFoodInbox', () => {
  it('adds each food under its inbox id, then empties the inbox', async () => {
    const { put, inbox, items, added, waiting, addMeal } = await setUp()
    put('a', {
      type: 'food',
      food: {
        name: '納豆',
        quantity: 50,
        unit: 'g',
        price: 40,
        nutrients: { energy: 100, salt: null },
      },
      at: 1,
    })
    put('b', {
      type: 'food',
      food: { name: '麦茶', quantity: 1, unit: '', price: null, ml: 500 },
      at: 2,
    })
    expect(await moveFoodInbox(items, addMeal, inbox)).toEqual({
      foods: 2,
      meals: 0,
    })
    expect(added).toEqual([
      [
        'a',
        {
          name: '納豆',
          quantity: 50,
          unit: 'g',
          price: 40,
          nutrients: { energy: 100 },
        },
      ],
      ['b', { name: '麦茶', quantity: 1, unit: '', price: null, ml: 500 }],
    ])
    expect(waiting).toEqual([])
  })

  it('leaves what does not open, and drops what holds no food', async () => {
    const { put, inbox, items, added, waiting, other, addMeal } = await setUp()
    put(
      'theirs',
      { type: 'food', food: { name: 'x', quantity: 1, unit: '' } },
      other.publicKey,
    )
    put('broken', { type: 'food', food: { name: '', quantity: 0 } })
    put('other', { type: 'note' })
    expect(await moveFoodInbox(items, addMeal, inbox)).toEqual({
      foods: 0,
      meals: 0,
    })
    expect(added).toEqual([])
    expect(waiting.map((item) => item.id)).toEqual(['theirs'])
  })

  const lunch = {
    type: 'meal',
    meal: { recordedOn: '2026-12-28', foods: [{ name: 'カレー' }] },
  }

  it('records a meal under its inbox id, after the foods', async () => {
    const { put, inbox, items, waiting, meals, addMeal } = await setUp()
    put('lunch', lunch)
    put('food', { type: 'food', food: { name: 'x', quantity: 1, unit: '' } })
    expect(await moveFoodInbox(items, addMeal, inbox)).toEqual({
      foods: 1,
      meals: 1,
    })
    expect(meals).toEqual([
      [
        'lunch',
        { content: 'カレー', amount: 0, recordedOn: '2026-12-28', items: [] },
      ],
    ])
    expect(waiting).toEqual([])
  })

  it('leaves a meal that could not be saved, and drops one refused', async () => {
    const { put, inbox, items, waiting } = await setUp()
    put('lunch', lunch)
    const offline = async () => {
      throw new Error('offline')
    }
    await expect(moveFoodInbox(items, offline, inbox)).rejects.toThrow()
    expect(waiting).toHaveLength(1)
    const refused = async () => {
      throw new RecordRefused('no')
    }
    expect((await moveFoodInbox(items, refused, inbox)).meals).toBe(0)
    expect(waiting).toEqual([])
  })
})
