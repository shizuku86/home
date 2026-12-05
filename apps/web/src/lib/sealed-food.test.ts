import { describe, expect, it } from 'vitest'

import { createSealedFood } from './sealed-food'
import type {
  FoodBlobs,
  FoodStore,
  FoodView,
  PhotoCipher,
  StoredFood,
} from './sealed-food'
import { FoodMoveConflict, moveFood } from './sealed-food-move'
import type { PlainFood } from './sealed-food-move'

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
  const blobStore: FoodBlobs = {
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

const views = (json: unknown) => json as FoodView[]

describe('sealed food records', () => {
  it('records and lists as the API: newest day first, kinds apart', async () => {
    const { food, tick } = foodOver()
    const meal = { content: ' カレー ', amount: 800, recordedOn: '2026-12-01' }
    expect(await food.request('meals', 'POST', '', meal)).toMatchObject({
      status: 201,
      json: { content: 'カレー', amount: 800, photos: [] },
    })
    tick()
    await food.request('meals', 'POST', '', {
      ...meal,
      recordedOn: '2026-11-30',
    })
    tick()
    await food.request('meals', 'POST', '', meal)
    const listed = views((await food.request('meals', 'GET', '?limit=50')).json)
    expect(listed.map((r) => r.id)).toEqual(['id3', 'id1', 'id2'])
    expect(views((await food.request('cooking', 'GET', '')).json)).toEqual([])
    // A meal is not a cooking record.
    expect((await food.request('cooking', 'GET', '/id1')).status).toBe(404)
  })

  it('refuses what the API refuses, and patches only what is given', async () => {
    const { food } = foodOver()
    for (const body of [
      {},
      { content: ' ', amount: 1, recordedOn: '2026-12-01' },
      { content: 'x', amount: 0.5, recordedOn: '2026-12-01' },
      { content: 'x', amount: -1, recordedOn: '2026-12-01' },
      { content: 'x', amount: 1, recordedOn: '2026-02-30' },
      { content: 'x', amount: '1', recordedOn: '2026-12-01' },
    ])
      expect((await food.request('meals', 'POST', '', body)).status).toBe(400)
    // Cooking needs a recipe and how many times it was eaten.
    expect(
      (
        await food.request('cooking', 'POST', '', {
          content: 'x',
          amount: 1,
          recordedOn: '2026-12-01',
        })
      ).status,
    ).toBe(400)
    const made = await food.request('cooking', 'POST', '', {
      content: '煮物',
      recipe: '煮る',
      amount: 900,
      timesEaten: 0,
      recordedOn: '2026-12-01',
    })
    expect(made.json).toMatchObject({ costPerMeal: null })
    // Unknown keys alone are no change.
    expect(
      (await food.request('cooking', 'PATCH', '/id1', { other: 1 })).status,
    ).toBe(400)
    expect(
      await food.request('cooking', 'PATCH', '/id1', { timesEaten: 3 }),
    ).toMatchObject({
      status: 200,
      json: { content: '煮物', timesEaten: 3, costPerMeal: 300 },
    })
    expect(
      (await food.request('cooking', 'PATCH', '/nope', { amount: 1 })).status,
    ).toBe(404)
    expect((await food.request('meals', 'GET', '?limit=101')).status).toBe(400)
  })

  it('keeps photos encrypted, up to six, and opens them', async () => {
    const { food, m } = foodOver()
    await food.request('meals', 'POST', '', {
      content: 'x',
      amount: 1,
      recordedOn: '2026-12-01',
    })
    const image = new Blob([png], { type: 'image/png' })
    for (let i = 0; i < 6; i++)
      expect((await food.addPhoto('meals', 'id1', image)).status).toBe(201)
    expect((await food.addPhoto('meals', 'id1', image)).status).toBe(409)
    expect(
      (await food.addPhoto('meals', 'id1', new Blob(['<svg/>']))).status,
    ).toBe(415)
    expect((await food.addPhoto('meals', 'nope', image)).status).toBe(404)
    expect(m.blobs.size).toBe(6)
    // What is kept is not the image as sent.
    for (const bytes of m.blobs.values())
      expect(Buffer.from(bytes).subarray(0, 8)).not.toEqual(Buffer.from(png))
    const [record] = views((await food.request('meals', 'GET', '')).json)
    expect(record.photos).toHaveLength(6)
    expect(record.photos[0].url).toBe(`sealed-photo:id1/${record.photos[0].id}`)
    const removed = record.photos[0].id
    expect((await food.removePhoto('meals', 'id1', removed)).status).toBe(204)
    expect(m.blobs.has(removed)).toBe(false)
    expect((await food.removePhoto('meals', 'id1', removed)).status).toBe(404)
  })

  it('plans again when another tab changed the record first', async () => {
    const { food, m } = foodOver()
    await food.request('meals', 'POST', '', {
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
    const patched = await food.request('meals', 'PATCH', '/id1', {
      content: 'y',
    })
    expect(patched.json).toMatchObject({ content: 'y', amount: 5 })
  })
})

describe('moving the plaintext records', () => {
  const plain = (photos: string[]): PlainFood => ({
    id: 'p1',
    photos: photos.map((id) => ({ id, url: `https://api/photos/${id}` })),
    content: 'カレー',
    amount: 800,
    recordedOn: '2026-11-01',
    createdAt: '2026-11-01T12:00:00.000Z',
    updatedAt: '2026-11-01T12:00:01.000Z',
  })
  const deps = (
    m: ReturnType<typeof memory>,
    meals: PlainFood[],
    accept = true,
  ) => ({
    store: m.store,
    blobs: m.blobStore,
    cipher,
    state: async () => ({
      sealed: false,
      audienceId: null,
      revision: 3,
      finished: false,
    }),
    page: async (kind: string, offset: number) =>
      kind === 'meals' ? meals.slice(offset, offset + 100) : [],
    photo: async () => ({ bytes: png, type: 'image/png' }),
    audience: async () => 'a',
    markSealed: async () => accept,
  })

  it('sends each photo once, even when run again', async () => {
    const m = memory()
    await expect(
      moveFood(deps(m, [plain(['f1', 'f2'])], false)),
    ).rejects.toBeInstanceOf(FoodMoveConflict)
    expect(m.puts()).toBe(2)
    // Run again: the record gained a photo meanwhile.
    expect(await moveFood(deps(m, [plain(['f1', 'f2', 'f3'])]))).toBe('a')
    expect(m.puts()).toBe(3)
    const { food } = foodOver(m)
    const [record] = views((await food.request('meals', 'GET', '')).json)
    expect(record).toMatchObject({ id: 'p1', content: 'カレー' })
    expect(record.photos).toHaveLength(3)
  })

  it('finishes a move recorded before its images were deleted', async () => {
    const m = memory()
    const marked: unknown[] = []
    expect(
      await moveFood({
        ...deps(m, [plain(['f1'])]),
        state: async () => ({
          sealed: true,
          audienceId: 'b',
          revision: 9,
          finished: false,
        }),
        markSealed: async (move: unknown) => {
          marked.push(move)
          return true
        },
      }),
    ).toBe('b')
    expect(marked).toEqual([{ audienceId: 'b', revision: 9 }])
    expect(m.puts()).toBe(0)
  })

  it('does nothing once the server says the records moved', async () => {
    const m = memory()
    expect(
      await moveFood({
        ...deps(m, [plain([])]),
        state: async () => ({
          sealed: true,
          audienceId: 'b',
          revision: 0,
          finished: true,
        }),
      }),
    ).toBe('b')
    expect(m.items.size).toBe(0)
  })
})
