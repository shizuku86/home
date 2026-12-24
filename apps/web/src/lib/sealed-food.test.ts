import { describe, expect, it } from 'vitest'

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
    tick: () => {
      clock += 1000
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
