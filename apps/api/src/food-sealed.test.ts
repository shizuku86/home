import { createAccount, createStore, loadSodium } from '@shizuku86/e2ee'
import { beforeEach, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import { maxBlobBytes } from './food-sealed'
import app from './index'
import { storeMoved } from './testing/moved'
import { sqliteD1 } from './testing/sqlite-d1'
// The browser's encrypted records and their move, run here against the
// real API with real libsodium.
import { createSealedFood, photoCipher } from '../../web/src/lib/sealed-food'
import type { FoodBlobs, FoodView } from '../../web/src/lib/sealed-food'
import { moveFood } from '../../web/src/lib/sealed-food-move'
import type { PlainFood } from '../../web/src/lib/sealed-food-move'

// Meal and cooking records moved to encrypted storage (food-sealed.ts):
// the move records itself only over what it read, deletes the plaintext
// rows and images, and closes the plaintext API; encrypted blobs are kept
// for their owner only.

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: () => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          return id
            ? { user: { id, email: `${id}@example.invalid`, name: id } }
            : null
        },
      },
    }),
  }
})

/** An R2 bucket in memory, enough for these routes. */
function memoryBucket() {
  const objects = new Map<string, Uint8Array>()
  const fail = { put: 0, list: 0 }
  return {
    objects,
    fail,
    put: async (key: string, value: Uint8Array | ArrayBuffer) => {
      if (fail.put > 0 && fail.put--) throw new Error('R2 failed')
      objects.set(key, new Uint8Array(value))
    },
    get: async (key: string) => {
      const bytes = objects.get(key)
      return bytes ? { body: new Blob([bytes]).stream() } : null
    },
    delete: async (keys: string | string[]) => {
      for (const key of [keys].flat()) objects.delete(key)
    },
    list: async ({ prefix }: { prefix: string }) => {
      if (fail.list > 0 && fail.list--) throw new Error('R2 failed')
      return {
        objects: [...objects.keys()]
          .filter((key) => key.startsWith(prefix))
          .map((key) => ({ key })),
        truncated: false,
      }
    },
  }
}

const AUDIENCE = '11111111-2222-4333-8444-555555555555'
const ORIGIN = 'http://localhost:3000'
let env: Record<string, unknown>
let sqlite: ReturnType<typeof sqliteD1>
let media: ReturnType<typeof memoryBucket>

beforeEach(() => {
  sqlite = sqliteD1()
  media = memoryBucket()
  for (const id of ['owner', 'other'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  env = {
    DB: sqlite.d1,
    MEDIA: media,
    ENVIRONMENT: 'development',
    WEB_ORIGIN: ORIGIN,
  }
})

const call = (
  path: string,
  method = 'GET',
  body?: unknown,
  {
    user = 'owner',
    expectedUser = user,
  }: { user?: string; expectedUser?: string | null } = {},
) =>
  app.request(
    `/api/v1${path}`,
    {
      method,
      headers: {
        'X-Test-User': user,
        Origin: ORIGIN,
        ...(body instanceof Uint8Array
          ? { 'Content-Type': 'image/png' }
          : { 'Content-Type': 'application/json' }),
        ...(expectedUser ? { 'X-Expected-User': expectedUser } : {}),
      },
      ...(body === undefined
        ? {}
        : { body: body instanceof Uint8Array ? body : JSON.stringify(body) }),
    },
    env,
  )

const state = async (user = 'owner') =>
  (await call('/food/sealed', 'GET', undefined, { user })).json<{
    sealed: boolean
    audienceId: string | null
    revision: number
    finished: boolean
  }>()

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])

async function fill(user: string) {
  const meal = await (
    await call(
      '/meals',
      'POST',
      { content: 'カレー', amount: 800, recordedOn: '2026-12-01' },
      { user },
    )
  ).json<{ id: string }>()
  await call(
    '/cooking',
    'POST',
    {
      content: '煮物',
      recipe: '煮る',
      amount: 500,
      timesEaten: 2,
      recordedOn: '2026-12-02',
    },
    { user },
  )
  expect(
    (await call(`/meals/${meal.id}/photos`, 'POST', png, { user })).status,
  ).toBe(201)
  return meal.id
}

const rows = (user: string) =>
  ['meal_record', 'cooking_record', 'record_photo'].map(
    (table) =>
      (
        sqlite.db
          .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`)
          .get(user) as { n: number }
      ).n,
  )

it('moves only over what it read, deletes the plaintext and closes its API', async () => {
  const mealId = await fill('owner')
  await fill('other')
  const read = await state()
  expect(read).toMatchObject({ sealed: false, audienceId: null })
  expect(read.revision).toBeGreaterThan(0)

  // A change made after the move read the records: refused, nothing gone.
  await call(`/meals/${mealId}`, 'PATCH', { amount: 900 })
  const move = { audienceId: AUDIENCE, revision: read.revision }
  expect((await call('/food/sealed', 'POST', move)).status).toBe(409)
  expect(rows('owner')).toEqual([1, 1, 1])

  const now = await state()
  // Written to encrypted storage first, as the move does; a meal not
  // written there keeps the move from being recorded.
  storeMoved(sqlite.db, 'owner', AUDIENCE, [{ table: 'meal_record', kind: 4 }])
  expect(
    (await call('/food/sealed', 'POST', { ...move, revision: now.revision }))
      .status,
  ).toBe(409)
  expect(rows('owner')).toEqual([1, 1, 1])
  storeMoved(sqlite.db, 'owner', AUDIENCE, [
    { table: 'cooking_record', kind: 5 },
  ])
  expect(
    (
      await call(
        '/food/sealed',
        'POST',
        { ...move, revision: now.revision },
        { expectedUser: null },
      )
    ).status,
  ).toBe(400)
  expect(
    (await call('/food/sealed', 'POST', { ...move, revision: now.revision }))
      .status,
  ).toBe(204)
  expect(await state()).toMatchObject({ sealed: true, audienceId: AUDIENCE })
  expect(rows('owner')).toEqual([0, 0, 0])
  expect([...media.objects.keys()].some((k) => k.includes('/owner/'))).toBe(
    false,
  )
  // Another user's records and photos stay.
  expect(rows('other')).toEqual([1, 1, 1])
  expect(
    [...media.objects.keys()].filter((k) => k.startsWith('photos/other/')),
  ).toHaveLength(1)

  for (const [path, method, body] of [
    ['/meals', 'GET'],
    ['/meals', 'POST', { content: 'x', amount: 1, recordedOn: '2026-12-03' }],
    [`/meals/${mealId}`, 'PATCH', { amount: 1 }],
    [`/meals/${mealId}/photos`, 'POST', png],
  ] as const)
    expect((await call(path, method, body)).status).toBe(410)
  expect(
    (await call('/meals', 'GET', undefined, { user: 'other' })).status,
  ).toBe(200)
  // Another audience later does not replace the recorded one.
  expect(
    (
      await call('/food/sealed', 'POST', {
        audienceId: '99999999-2222-4333-8444-555555555555',
        revision: (await state()).revision,
      })
    ).status,
  ).toBe(409)
})

it('keeps encrypted blobs for their owner only, once each', async () => {
  const id = '22222222-3333-4444-8555-666666666666'
  const bytes = new Uint8Array([1, 2, 3, 4])
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(201)
  // Sent again (an answer lost): accepted; other bytes or user: refused.
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(204)
  expect(
    (await call(`/blobs/${id}`, 'PUT', new Uint8Array([1, 2]))).status,
  ).toBe(409)
  expect(
    (await call(`/blobs/${id}`, 'PUT', bytes, { user: 'other' })).status,
  ).toBe(409)
  const read = await call(`/blobs/${id}`)
  expect(read.status).toBe(200)
  expect(new Uint8Array(await read.arrayBuffer())).toEqual(bytes)
  expect(
    (await call(`/blobs/${id}`, 'GET', undefined, { user: 'other' })).status,
  ).toBe(404)
  expect(
    (await call(`/blobs/${id}`, 'DELETE', undefined, { user: 'other' })).status,
  ).toBe(204)
  expect((await call(`/blobs/${id}`)).status).toBe(200)
  expect((await call(`/blobs/${id}`, 'DELETE')).status).toBe(204)
  expect((await call(`/blobs/${id}`)).status).toBe(404)
  expect(media.objects.size).toBe(0)

  expect((await call('/blobs/not-an-id', 'PUT', bytes)).status).toBe(400)
  expect(
    (await call(`/blobs/${id}`, 'PUT', new Uint8Array(maxBlobBytes + 1)))
      .status,
  ).toBe(413)
  expect(
    (
      await app.request(
        `/api/v1/blobs/${id}`,
        { method: 'PUT', body: bytes },
        env,
      )
    ).status,
  ).toBe(401)
})

it('moves the records and photos into encrypted storage and serves them', async () => {
  const sodium = await loadSodium()
  const account = createAccount(sodium, 'owner', 'owner password', new Date(0))
  sqlite.db
    .prepare(
      `INSERT INTO user_key (user_id, key_version, signing_public,
        receiving_public, certificate_created_at, signature, created_at)
      VALUES (?, 1, ?, ?, 0, ?, 0)`,
    )
    .run(
      'owner',
      account.wire.signingPublicKey,
      account.wire.receivingPublicKey,
      account.wire.signature,
    )
  let vault: { schema: number; [key: string]: unknown } = { schema: 1 }
  const checkpoints = new Map<string, bigint>()
  const store = createStore({
    sodium,
    authUserId: 'owner',
    secrets: account.secrets,
    signingPublicKey: account.wire.signingPublicKey,
    readVault: () => vault,
    updateVault: async (change) => {
      const next = change(structuredClone(vault))
      if (next) vault = next
      return vault
    },
    checkpoints: {
      get: (key) => checkpoints.get(key) ?? 0n,
      raise: (key, value) => {
        if (value > (checkpoints.get(key) ?? 0n)) checkpoints.set(key, value)
      },
    },
    transport: {
      request: async (path, init = {}) => {
        const response = await call(path, init.method ?? 'GET', init.body)
        return { status: response.status, json: await response.json() }
      },
    },
  })
  const blobs: FoodBlobs = {
    put: async (id, bytes) => {
      const r = await call(`/blobs/${id}`, 'PUT', bytes)
      if (!r.ok) throw new Error(`put ${r.status}`)
    },
    get: async (id) =>
      new Uint8Array(await (await call(`/blobs/${id}`)).arrayBuffer()),
    remove: async (id) => {
      await call(`/blobs/${id}`, 'DELETE')
    },
  }
  const cipher = photoCipher(sodium)

  await fill('owner')
  const plainMeals = await (await call('/meals?limit=100')).json<PlainFood[]>()
  const plainCooking = await (
    await call('/cooking?limit=100')
  ).json<PlainFood[]>()

  const audienceId = await moveFood({
    store,
    blobs,
    cipher,
    state: () => state(),
    page: async (kind, offset) =>
      (await call(`/${kind}?limit=100&offset=${offset}`)).json<PlainFood[]>(),
    photo: async (id) => {
      const r = await call(`/photos/${id}`)
      return {
        bytes: new Uint8Array(await r.arrayBuffer()),
        type: r.headers.get('Content-Type') ?? '',
      }
    },
    audience: () => store.createAudience(),
    markSealed: async (move) =>
      (await call('/food/sealed', 'POST', move)).status === 204,
  })
  expect((await state()).audienceId).toBe(audienceId)
  expect(rows('owner')).toEqual([0, 0, 0])
  expect((await call('/meals')).status).toBe(410)

  // Opened again: the same records; the photo opens to the same image.
  const food = createSealedFood({ store, audienceId, blobs, cipher })
  const meals = (await food.request('meals', 'GET', '')).json as FoodView[]
  expect(meals).toHaveLength(1)
  const strip = (v: { photos: unknown[] }) => ({
    ...v,
    photos: v.photos.length,
  })
  expect(strip(meals[0])).toEqual(strip(plainMeals[0]))
  const cooking = (await food.request('cooking', 'GET', '')).json as FoodView[]
  expect(strip(cooking[0])).toEqual(strip(plainCooking[0]))
  const opened = await food.photoUrl(meals[0].photos[0].url)
  const shown = new Uint8Array(await (await fetch(opened)).arrayBuffer())
  expect(shown).toEqual(png)
  // Nothing of the image or the record readable on the server.
  for (const [key, bytes] of media.objects)
    if (key.startsWith('blobs/owner/'))
      expect(Buffer.from(bytes).includes(Buffer.from(png))).toBe(false)
  for (const row of sqlite.db
    .prepare('SELECT ciphertext FROM sealed_item')
    .all() as { ciphertext: string }[])
    expect(row.ciphertext).not.toContain('カレー')

  // Changes go to the encrypted records: a photo added, then removed.
  const added = await food.addPhoto(
    'meals',
    meals[0].id,
    new Blob([png], { type: 'image/png' }),
  )
  expect(added.status).toBe(201)
  const photoId = (added.json as { id: string }).id
  expect((await food.removePhoto('meals', meals[0].id, photoId)).status).toBe(
    204,
  )
  expect((await call(`/blobs/${photoId}`)).status).toBe(404)
  const edited = await food.request('cooking', 'PATCH', `/${cooking[0].id}`, {
    timesEaten: 4,
  })
  expect(edited).toMatchObject({
    status: 200,
    json: { timesEaten: 4, costPerMeal: 125 },
  })
})

it('deletes the plaintext images again when the first try failed', async () => {
  await fill('owner')
  const { revision } = await state()
  storeMoved(sqlite.db, 'owner', AUDIENCE, [
    { table: 'meal_record', kind: 4 },
    { table: 'cooking_record', kind: 5 },
  ])
  media.fail.list = 1
  const move = { audienceId: AUDIENCE, revision }
  expect((await call('/food/sealed', 'POST', move)).status).toBe(500)
  // Recorded, not finished: the image is still there.
  expect(await state()).toMatchObject({ sealed: true, finished: false })
  expect([...media.objects.keys()].some((k) => k.startsWith('photos/'))).toBe(
    true,
  )
  // Recording it again (the revision no longer matters) deletes the rest.
  expect(
    (
      await call('/food/sealed', 'POST', {
        ...move,
        revision: (await state()).revision,
      })
    ).status,
  ).toBe(204)
  expect(await state()).toMatchObject({ sealed: true, finished: true })
  expect([...media.objects.keys()].some((k) => k.startsWith('photos/'))).toBe(
    false,
  )
})

it('keeps no row for bytes that were not stored', async () => {
  const id = '33333333-3333-4444-8555-666666666666'
  const bytes = new Uint8Array([9, 9, 9])
  media.fail.put = 1
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(500)
  expect((await call(`/blobs/${id}`)).status).toBe(404)
  // Sent again: stored this time.
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(201)
  expect(
    new Uint8Array(await (await call(`/blobs/${id}`)).arrayBuffer()),
  ).toEqual(bytes)
})
