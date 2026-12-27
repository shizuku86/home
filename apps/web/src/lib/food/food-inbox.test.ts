import { describe, expect, it } from 'vitest'
import { loadSodium } from '@shizuku86/e2ee'

import { nutrientUnits as apiNutrientUnits } from '../../../../api/src/inbox/food-fields'
import { moveFoodInbox } from './food-inbox'
import type { FoodInbox, InboxItem } from './food-inbox'
import { nutrientUnits } from './nutrients'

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
  }
  return { put, inbox, items, added, waiting, other }
}

describe('moveFoodInbox', () => {
  it('adds each food under its inbox id, then empties the inbox', async () => {
    const { put, inbox, items, added, waiting } = await setUp()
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
    expect(await moveFoodInbox(items, inbox)).toBe(2)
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
    const { put, inbox, items, added, waiting, other } = await setUp()
    put(
      'theirs',
      { type: 'food', food: { name: 'x', quantity: 1, unit: '' } },
      other.publicKey,
    )
    put('broken', { type: 'food', food: { name: '', quantity: 0 } })
    put('other', { type: 'note' })
    expect(await moveFoodInbox(items, inbox)).toBe(0)
    expect(added).toEqual([])
    expect(waiting.map((item) => item.id)).toEqual(['theirs'])
  })

  it('takes the same nutrients as the API puts in', () => {
    expect(apiNutrientUnits).toEqual(nutrientUnits)
  })
})
