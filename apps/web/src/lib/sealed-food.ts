// Meal and cooking records, encrypted (docs/e2ee-design.md stage 7). Each
// record is one encrypted item, of kind `meal` or `cooking`, in an audience
// only its owner reads. Its photos are encrypted blobs: each has its own
// key, kept inside the record, so whoever reads the record can open its
// photos, and the server keeps bytes it cannot read.
//
// `createSealedFood` answers the meals page's requests (docs/meals-api.md)
// from the encrypted items, here in the browser.

import { FoodEntries, rewrite } from './food/food-entries'
import type { FoodPlan } from './food/food-entries'
import { fieldsOf } from './food/food-fields'
import type { Fields } from './food/food-fields'
import { codeOf } from './food/food-kinds'
import type { FoodKind } from './food/food-kinds'
import { FoodPhotos } from './food/food-photos'
import type {
  FoodBlobs,
  FoodResponse,
  FoodStore,
  PhotoCipher,
  StoredFood,
} from './food/food-types'
import { foodViewOf } from './food/food-view'
import { recordPage } from './sealed-records/record-page'
import { answer, invalid, notFound } from './sealed-records/record-response'
import { nextUpdated } from './sealed-records/record-times'

export interface SealedFoodDeps {
  store: FoodStore
  audienceId: string
  blobs: FoodBlobs
  cipher: PhotoCipher
  now?: () => number
  newId?: () => string
}

export function createSealedFood(deps: SealedFoodDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new FoodEntries(deps.store, deps.audienceId)
  const photos = new FoodPhotos(entries, {
    blobs: deps.blobs,
    cipher: deps.cipher,
    now,
    newId,
  })
  const change = (plan: () => FoodPlan) => entries.change(plan)

  function list(kind: FoodKind, query: URLSearchParams) {
    const page = recordPage(query)
    if (!page) return invalid()
    return answer(
      200,
      entries
        .sorted(kind)
        .slice(page.offset, page.offset + page.limit)
        .map(([id, e]) => foodViewOf(id, e.value, kind === 'cooking')),
    )
  }

  function create(kind: FoodKind, body: Record<string, unknown>) {
    const cooking = kind === 'cooking'
    const fields = fieldsOf(cooking, body, false)
    if (!fields) return invalid()
    const id = newId()
    return change(() => {
      const at = now()
      const record: StoredFood = {
        schema: 1,
        ...(fields as Fields),
        photos: [],
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [
          { id, kind: codeOf(kind), expectedVersion: 0n, value: record },
        ],
        result: () => answer(201, foodViewOf(id, record, cooking)),
      }
    })
  }

  function patch(kind: FoodKind, id: string, body: Record<string, unknown>) {
    const cooking = kind === 'cooking'
    const fields = fieldsOf(cooking, body, true)
    if (!fields || !Object.keys(fields).length) return invalid()
    return change(() => {
      const entry = entries.ofKind(kind, id)
      if (!entry) return { changes: [], result: notFound }
      const record: StoredFood = {
        ...entry.value,
        ...fields,
        updatedAt: nextUpdated(now(), entry.value.updatedAt),
      }
      return {
        changes: [rewrite(id, entry, record)],
        result: () => answer(200, foodViewOf(id, record, cooking)),
      }
    })
  }

  /**
   * Answers one request of the meals or cooking API (`path` below
   * `/api/v1/{kind}`, query included), as docs/meals-api.md describes.
   */
  async function request(
    kind: FoodKind,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<FoodResponse> {
    await entries.refresh()
    const url = new URL(path || '/', 'https://food.invalid')
    const route = url.pathname.replace(/\/+$/, '')
    if (route === '' && method === 'GET') return list(kind, url.searchParams)
    const input = (body ?? {}) as Record<string, unknown>
    if (typeof input !== 'object' || Array.isArray(input)) return invalid()
    if (route === '' && method === 'POST') return create(kind, input)
    const match = /^\/([^/]+)$/.exec(route)
    if (match) {
      const id = decodeURIComponent(match[1])
      if (method === 'GET') {
        const entry = entries.ofKind(kind, id)
        return entry
          ? answer(200, foodViewOf(id, entry.value, kind === 'cooking'))
          : notFound()
      }
      if (method === 'PATCH') return patch(kind, id, input)
    }
    return notFound()
  }

  return {
    request,
    addPhoto: (kind: FoodKind, id: string, image: Blob) =>
      photos.add(kind, id, image),
    removePhoto: (kind: FoodKind, id: string, photoId: string) =>
      photos.remove(kind, id, photoId),
    photoUrl: (url: string) => photos.url(url),
  }
}

export type SealedFood = ReturnType<typeof createSealedFood>
