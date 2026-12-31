import { describe, expect, it } from 'vitest'
import {
  basicNutrients,
  nutrientGroups,
  nutrientKeys,
  nutrientsIn,
  searchedAs,
} from './food/nutrients'

import { eatenAs, mealText } from './food/food-items'
import { createSealedFood } from './sealed-food'
import type { FoodStore, StoredFood } from './food/food-types'
import { RecordRefused } from './sealed-records/record-refused'
import type { PhotoCipher, SealedBlobs } from './photos/photo-types'

// The meal and cooking records' rules over an in-memory store with the
// encrypted store's versioning, and a cipher that only marks its bytes.

class Conflict extends Error {
  status = 409
}

function memory() {
  const items = new Map<
    string,
    { kind: number; version: bigint; state: number; json: string }
  >()
  const blobs = new Map<string, Uint8Array>()
  let puts = 0
  const store: FoodStore = {
    readAudience: async () => ({
      items: [...items.entries()].map(([id, item]) => ({ id, ...item })),
      problems: { missing: [], mismatched: [], unlisted: [] },
    }),
    writeItems: async (_audience, list) => {
      for (const w of list)
        if ((items.get(w.id!)?.version ?? 0n) !== (w.expectedVersion ?? 0n))
          throw new Conflict('changed')
      for (const w of list)
        items.set(w.id!, {
          kind: w.kind,
          version: (items.get(w.id!)?.version ?? 0n) + 1n,
          state: w.json === undefined ? 2 : 1,
          json: w.json ?? '',
        })
      return list.map((w) => w.id!)
    },
  }
  const blobStore: SealedBlobs = {
    put: async (id, bytes) => {
      puts++
      blobs.set(id, bytes)
    },
    get: async (id) => {
      const bytes = blobs.get(id)
      if (!bytes) throw new Error('missing')
      return bytes
    },
    remove: async (id) => {
      blobs.delete(id)
    },
  }
  return { store, items, blobs, blobStore, puts: () => puts }
}

const cipher: PhotoCipher = {
  seal: (bytes, ad) => ({
    key: 'k',
    data: new Uint8Array([...new TextEncoder().encode(ad), 0, ...bytes]),
  }),
  open: (_key, data, ad) => {
    const prefix = new TextEncoder().encode(ad)
    if (!prefix.every((b, i) => data[i] === b)) throw new Error('wrong ad')
    return data.slice(prefix.length + 1)
  },
}

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function foodOver(m = memory()) {
  let clock = Date.parse('2026-12-01T00:00:00Z')
  let ids = 0
  const food = createSealedFood({
    store: m.store,
    audienceId: 'a',
    blobs: m.blobStore,
    cipher,
    now: () => clock,
    newId: () => `id${++ids}`,
  })
  return {
    m,
    food,
    tick: (ms = 1000) => {
      clock += ms
    },
  }
}

const page = { limit: 50, offset: 0 }
const meal = { content: ' カレー ', amount: 800, recordedOn: '2026-12-01' }

describe('sealed food records', () => {
  it('records and lists them: newest day first, kinds apart', async () => {
    const { food, tick } = foodOver()
    expect(await food.create('meals', meal)).toMatchObject({
      content: 'カレー',
      amount: 800,
      photos: [],
    })
    tick()
    await food.create('meals', { ...meal, recordedOn: '2026-11-30' })
    tick()
    await food.create('meals', meal)
    const listed = await food.list('meals', page)
    expect(listed.map((r) => r.id)).toEqual(['id3', 'id1', 'id2'])
    expect(
      (await food.list('meals', { limit: 1, offset: 1 })).map((r) => r.id),
    ).toEqual(['id1'])
    expect(await food.list('cooking', page)).toEqual([])
    // A meal is not a cooking record.
    await expect(food.update('cooking', 'id1', { amount: 1 })).rejects.toThrow(
      RecordRefused,
    )
  })

  it('refuses what is not valid, and updates only what is given', async () => {
    const { food } = foodOver()
    for (const body of [
      {},
      { content: ' ', amount: 1, recordedOn: '2026-12-01' },
      { content: 'x', amount: 0.5, recordedOn: '2026-12-01' },
      { content: 'x', amount: -1, recordedOn: '2026-12-01' },
      { content: 'x', amount: 1, recordedOn: '2026-02-30' },
      { content: 'x', amount: '1', recordedOn: '2026-12-01' },
    ])
      await expect(food.create('meals', body)).rejects.toThrow(
        '入力内容を確認してください。',
      )
    // Cooking needs a recipe and how many times it was eaten.
    await expect(
      food.create('cooking', {
        content: 'x',
        amount: 1,
        recordedOn: '2026-12-01',
      }),
    ).rejects.toThrow(RecordRefused)
    const made = await food.create('cooking', {
      content: '煮物',
      recipe: '煮る',
      amount: 900,
      timesEaten: 0,
      recordedOn: '2026-12-01',
    })
    expect(made).toMatchObject({ costPerMeal: null })
    // Unknown keys alone are no change.
    await expect(food.update('cooking', 'id1', { other: 1 })).rejects.toThrow(
      RecordRefused,
    )
    expect(
      await food.update('cooking', 'id1', { timesEaten: 3 }),
    ).toMatchObject({ content: '煮物', timesEaten: 3, costPerMeal: 300 })
    await expect(food.update('cooking', 'nope', { amount: 1 })).rejects.toThrow(
      '記録が見つかりません',
    )
  })

  it('keeps photos encrypted, up to six, and opens them', async () => {
    const { food, m } = foodOver()
    await food.create('meals', {
      content: 'x',
      amount: 1,
      recordedOn: '2026-12-01',
    })
    const image = new Blob([png], { type: 'image/png' })
    for (let i = 0; i < 6; i++) await food.addPhoto('meals', 'id1', image)
    await expect(food.addPhoto('meals', 'id1', image)).rejects.toThrow('6枚')
    await expect(
      food.addPhoto('meals', 'id1', new Blob(['<svg/>'])),
    ).rejects.toThrow('使えません')
    await expect(food.addPhoto('meals', 'nope', image)).rejects.toThrow(
      '記録が見つかりません',
    )
    expect(m.blobs.size).toBe(6)
    // What is kept is not the image as sent.
    for (const bytes of m.blobs.values())
      expect(Buffer.from(bytes).subarray(0, 8)).not.toEqual(Buffer.from(png))
    const [record] = await food.list('meals', page)
    expect(record.photos).toHaveLength(6)
    expect(record.photos[0].url).toBe(`sealed-photo:id1/${record.photos[0].id}`)
    const removed = record.photos[0].id
    await food.removePhoto('meals', 'id1', removed)
    expect(m.blobs.has(removed)).toBe(false)
    // Already gone counts as removed.
    await food.removePhoto('meals', 'id1', removed)
  })

  it('deletes a record with its photos, unless it changed unseen', async () => {
    const { food, m, tick } = foodOver()
    await food.create('meals', meal)
    await food.create('cooking', {
      content: 'カレー',
      amount: 1000,
      recordedOn: '2026-12-01',
      recipe: '煮る',
      timesEaten: 2,
    })
    const image = new Blob([png], { type: 'image/png' })
    await food.addPhoto('meals', 'id1', image)
    await food.addPhoto('meals', 'id1', image)
    expect(m.blobs.size).toBe(2)
    const [seen] = await food.list('meals', page)
    // Another tab edits it after it was read: not deleted.
    tick()
    await food.update('meals', 'id1', { amount: 900 })
    await expect(food.remove('meals', 'id1', seen.updatedAt)).rejects.toThrow(
      'ほかの画面',
    )
    expect(await food.list('meals', page)).toHaveLength(1)
    // Of the other kind, it is not found.
    await expect(food.remove('cooking', 'id1', seen.updatedAt)).rejects.toThrow(
      '記録が見つかりません',
    )
    const [latest] = await food.list('meals', page)
    await food.remove('meals', 'id1', latest.updatedAt)
    expect(await food.list('meals', page)).toEqual([])
    expect(m.blobs.size).toBe(0)
    // A time that is not one is refused.
    await expect(food.remove('cooking', 'id2', 'x')).rejects.toThrow()
    // The cooking stays.
    expect(await food.list('cooking', page)).toHaveLength(1)
    await expect(food.remove('meals', 'id1', latest.updatedAt)).rejects.toThrow(
      '記録が見つかりません',
    )
  })

  it('plans again when another tab changed the record first', async () => {
    const { food, m } = foodOver()
    await food.create('meals', {
      content: 'x',
      amount: 1,
      recordedOn: '2026-12-01',
    })
    // Another tab changes the amount.
    const item = m.items.get('id1')!
    const record = JSON.parse(item.json) as StoredFood
    m.items.set('id1', {
      ...item,
      version: item.version + 1n,
      json: JSON.stringify({
        ...record,
        amount: 5,
        updatedAt: record.updatedAt + 1,
      }),
    })
    expect(await food.update('meals', 'id1', { content: 'y' })).toMatchObject({
      content: 'y',
      amount: 5,
    })
  })
})

describe('いつもの食べ物', () => {
  const natto = { name: ' 納豆 ', quantity: 50, unit: 'g', price: 40 }

  it('keeps foods once, in the order of their names, and changes them', async () => {
    const { food, tick } = foodOver()
    const added = await food.items.add('f1', natto)
    expect(added).toMatchObject({ name: '納豆', quantity: 50, price: 40 })
    expect(await food.items.add('f1', { ...natto, name: '別' })).toEqual(added)
    await food.items.add('f2', { name: 'ご飯', quantity: 150, unit: 'g' })
    expect((await food.items.list()).map((f) => f.name)).toEqual([
      'ご飯',
      '納豆',
    ])
    tick()
    const changed = await food.items.update(added, { ...natto, price: 45 })
    await expect(food.items.update(added, natto)).rejects.toBeInstanceOf(
      RecordRefused,
    )
    await food.items.remove(changed)
    expect((await food.items.list()).map((f) => f.name)).toEqual(['ご飯'])
  })

  it('refuses a food without a name, a quantity of 0 or a price in parts', async () => {
    const { food } = foodOver()
    for (const wrong of [
      { ...natto, name: ' ' },
      { ...natto, quantity: 0 },
      { ...natto, quantity: 1.005 },
      { ...natto, price: 1.5 },
      { ...natto, unit: 'とても長い単位の名前です' },
    ])
      await expect(food.items.add('f', wrong)).rejects.toBeInstanceOf(
        RecordRefused,
      )
  })

  it('is not among the meals, nor are the meals among the foods', async () => {
    const { food } = foodOver()
    await food.items.add('f1', natto)
    await food.create('meals', meal)
    expect(await food.list('meals', page)).toHaveLength(1)
    expect(await food.items.list()).toHaveLength(1)
  })

  it('records a meal of foods alone, and keeps its copy of them', async () => {
    const { food, tick } = foodOver()
    const kept = await food.items.add('f1', natto)
    const items = [eatenAs(kept, 100)]
    expect(items[0]).toEqual({
      itemId: 'f1',
      name: '納豆',
      quantity: 100,
      unit: 'g',
      price: 80,
    })
    const saved = await food.create('meals', {
      content: '',
      amount: 80,
      recordedOn: '2026-12-01',
      items,
    })
    expect(mealText(saved)).toBe('納豆 100g')
    tick()
    await food.items.remove(kept)
    const [listed] = await food.list('meals', page)
    expect(listed.items).toEqual(items)
    // Taking the foods out leaves nothing said: refused.
    await expect(
      food.update('meals', saved.id, { items: [] }),
    ).rejects.toBeInstanceOf(RecordRefused)
    const noted = await food.update('meals', saved.id, {
      items: [],
      content: 'パン',
    })
    expect(noted.items).toBeUndefined()
    expect(mealText(noted)).toBe('パン')
  })

  it('refuses a meal that says nothing, and foods on a cooking', async () => {
    const { food } = foodOver()
    await expect(
      food.create('meals', { ...meal, content: ' ' }),
    ).rejects.toBeInstanceOf(RecordRefused)
    await expect(
      food.create('meals', { ...meal, content: '', items: [] }),
    ).rejects.toBeInstanceOf(RecordRefused)
    const cooked = await food.create('cooking', {
      ...meal,
      recipe: '煮る',
      timesEaten: 2,
      items: [{ itemId: null, name: 'x', quantity: 1, unit: '', price: null }],
    })
    expect(cooked.items).toBeUndefined()
  })

  it('writes what was eaten with the words after the foods', () => {
    expect(
      mealText({
        content: 'みそ汁',
        items: [
          { itemId: null, name: '納豆', quantity: 50, unit: 'g', price: 40 },
          { itemId: null, name: '卵', quantity: 1.5, unit: '個', price: null },
        ],
      }),
    ).toBe('納豆 50g、卵 1.5個\nみそ汁')
  })

  const latte = {
    name: 'カフェオレ',
    quantity: 1,
    unit: '',
    ml: 500,
    price: 151,
    nutrients: { energy: 190, fat: 0, salt: 0.255, sugar: null, other: 3 },
  }

  it('keeps a drink with its ml and nutrients, after the foods', async () => {
    const { food, tick } = foodOver()
    const added = await food.items.add('d1', latte)
    await food.items.add('f1', natto)
    const listed = await food.items.list()
    expect(listed.map((f) => f.name)).toEqual(['納豆', 'カフェオレ'])
    expect(listed[1]).toEqual(added)
    // Not known (null) and unknown names are left out; 0 is kept.
    expect(added.ml).toBe(500)
    expect(added.nutrients).toEqual({ energy: 190, fat: 0, salt: 0.255 })
    expect(listed[0]).not.toHaveProperty('ml')
    expect(listed[0]).not.toHaveProperty('nutrients')
    // What an edit takes out does not stay.
    tick()
    const changed = await food.items.update(added, natto)
    expect(changed.createdAt).toBe(added.createdAt)
    for (const again of await food.items.list()) {
      expect(again).not.toHaveProperty('ml')
      expect(again).not.toHaveProperty('nutrients')
    }
  })

  it('refuses a drink of 0 ml, and a nutrient below 0 or not a number', async () => {
    const { food } = foodOver()
    for (const wrong of [
      { ...latte, ml: 0 },
      { ...latte, ml: '500' },
      { ...latte, nutrients: { energy: -1 } },
      { ...latte, nutrients: { energy: Number.NaN } },
      { ...latte, nutrients: { salt: 0.0001 } },
      { ...latte, nutrients: [1] },
    ])
      await expect(food.items.add('d', wrong)).rejects.toBeInstanceOf(
        RecordRefused,
      )
  })

  it('records a drink at a meal, its nutrients in step with how many', async () => {
    const { food } = foodOver()
    const kept = await food.items.add('d1', latte)
    await food.create('meals', {
      content: '',
      amount: 227,
      recordedOn: '2026-12-01',
      items: [eatenAs(kept, 1.5)],
    })
    const [listed] = await food.list('meals', page)
    expect(listed.items).toEqual([
      {
        itemId: 'd1',
        name: 'カフェオレ',
        quantity: 1.5,
        unit: '',
        ml: 500,
        price: 227,
        nutrients: { energy: 285, fat: 0, salt: 0.383 },
      },
    ])
    expect(mealText(listed)).toBe('カフェオレ 500ml×1.5')
    expect(mealText({ content: '', items: [eatenAs(kept, 1)] })).toBe(
      'カフェオレ 500ml',
    )
  })

  it('keeps every nutrient there is, and as eaten', async () => {
    const { food } = foodOver()
    const all = Object.fromEntries(nutrientKeys.map((key) => [key, 1.5]))
    const kept = await food.items.add('a1', { ...latte, nutrients: all })
    expect((await food.items.list())[0].nutrients).toEqual(all)
    expect(eatenAs(kept, 2).nutrients).toEqual(
      Object.fromEntries(nutrientKeys.map((key) => [key, 3])),
    )
  })

  it('has each nutrient once: a basic one, or in one group', () => {
    const keys = [...basicNutrients, ...nutrientGroups.flatMap(nutrientsIn)]
    expect(keys).toEqual(nutrientKeys)
    // Those of the owner's list (docs/meals-api.md), none missing.
    expect(new Set(keys).size).toBe(170)
    expect(basicNutrients).toHaveLength(12)
  })

  it('searches a nutrient in hiragana, and without its hyphen', () => {
    expect(searchedAs('たんぱく')).toBe(searchedAs('タンパク'))
    expect(searchedAs('α-リノレン酸')).toContain(searchedAs('αリノレン'))
    expect(searchedAs('ＤＨＡ')).toBe('dha')
  })
})

describe('gum', () => {
  const gumFood = { name: 'ガム', unit: '個' }
  const day = '2026-12-01'
  const minutes = (n: number) => n * 60_000

  it('chewed with nothing between is one snack, with the time of each', async () => {
    const { food, tick } = foodOver()
    const first = await food.chewGum(day, gumFood)
    const start = Date.parse(first.createdAt)
    tick(minutes(20))
    // While the first is chewed, then hours after the second ended.
    expect((await food.chewGum(day, gumFood)).id).toBe(first.id)
    tick(minutes(10))
    await food.endGum(first.id, start + minutes(20))
    tick(minutes(180))
    await food.chewGum(day, gumFood)
    expect(await food.meals()).toEqual([
      expect.objectContaining({
        mealKind: 'snack',
        amount: 0,
        items: [expect.objectContaining({ name: 'ガム', quantity: 3 })],
        gum: {
          pieces: [
            { startedAt: start },
            {
              startedAt: start + minutes(20),
              endedAt: start + minutes(30),
            },
            { startedAt: start + minutes(210) },
          ],
        },
      }),
    ])
  })

  it('after anything else, or on another day, is a snack of its own', async () => {
    const { food, tick } = foodOver()
    const chewed = async (on = day) => {
      tick()
      await food.chewGum(on, gumFood)
      const gums = (await food.meals()).filter((one) => one.gum)
      return gums.map((one) => one.items?.[0].quantity).sort()
    }
    const eat = (mealKind: string, recordedOn = day) => {
      tick()
      return food.create('meals', { ...meal, mealKind, recordedOn })
    }
    await eat('breakfast')
    expect(await chewed()).toEqual([1])
    // What was eaten the day before does not part them; a snack does.
    await eat('dinner', '2026-11-30')
    expect(await chewed()).toEqual([2])
    await eat('snack')
    expect(await chewed()).toEqual([1, 2])
    expect(await chewed()).toEqual([2, 2])
    await eat('lunch')
    expect(await chewed()).toEqual([1, 2, 2])
    expect(await chewed('2026-12-02')).toEqual([1, 1, 2, 2])
  })

  it('ended twice, the first stands', async () => {
    const { food, tick } = foodOver()
    const { id, createdAt } = await food.chewGum(day, gumFood)
    const ended = await food.endGum(id, Date.parse(createdAt))
    tick()
    const again = await food.endGum(id, Date.parse(createdAt))
    expect(again.gum).toEqual(ended.gum)
  })

  it('goes on from a record made before, not from one made more of', async () => {
    const { food, tick } = foodOver()
    const items = [{ itemId: null, ...gumFood, quantity: 1, price: null }]
    const old = await food.create('meals', {
      content: '',
      amount: 0,
      recordedOn: day,
      mealKind: 'snack',
      items,
      gum: {},
    })
    tick()
    expect((await food.chewGum(day, gumFood)).id).toBe(old.id)
    await food.update('meals', old.id, { amount: 100 })
    tick()
    expect((await food.chewGum(day, gumFood)).id).not.toBe(old.id)
  })

  it('ends the piece shown, not one another device began since', async () => {
    const m = memory()
    const [here, there] = [foodOver(m), foodOver(m)]
    const { id, createdAt } = await here.food.chewGum(day, gumFood)
    there.tick(minutes(5))
    const second = await there.food.chewGum(day, gumFood)
    here.tick(minutes(6))
    const ended = await here.food.endGum(id, Date.parse(createdAt))
    expect(ended.gum).toEqual(second.gum)
    expect(ended.gum?.pieces).toHaveLength(2)
    expect((await there.food.meals())[0].gum).toEqual(second.gum)
  })

  it('made fewer by an edit, loses its last pieces', async () => {
    const { food, tick } = foodOver()
    const { id, createdAt, items } = await food.chewGum(day, gumFood)
    tick()
    await food.chewGum(day, gumFood)
    await food.update('meals', id, { items })
    expect((await food.meals())[0]).toMatchObject({
      items: [{ quantity: 1 }],
      gum: { pieces: [{ startedAt: Date.parse(createdAt) }] },
    })
  })
})
