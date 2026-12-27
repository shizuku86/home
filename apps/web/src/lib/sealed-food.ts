// Meal and cooking records, encrypted (docs/e2ee-design.md stage 7). Each
// record is one encrypted item, of kind `meal` or `cooking`, in an audience
// only its owner reads. Its photos are encrypted blobs: each has its own
// key, kept inside the record, so whoever reads the record can open its
// photos, and the server keeps bytes it cannot read.

import { FoodEntries, rewrite } from './food/food-entries'
import { eatenSomething, fieldsOf } from './food/food-fields'
import type { Fields } from './food/food-fields'
import { codeOf } from './food/food-kinds'
import type { FoodKind } from './food/food-kinds'
import type { FoodStore, FoodView, StoredFood } from './food/food-types'
import { foodViewOf } from './food/food-view'
import { moveFoodInbox } from './food/food-inbox'
import type { FoodInbox } from './food/food-inbox'
import { createSealedFoodItems } from './food/sealed-food-items'
import { RecordPhotos } from './photos/record-photos'
import type { PhotoCipher, PhotoView, SealedBlobs } from './photos/photo-types'
import { pageOf } from './sealed-records/list-page'
import type { ListPage } from './sealed-records/list-page'
import { RecordRefused, refusedPlan } from './sealed-records/record-refused'
import { nextUpdated } from './sealed-records/record-times'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
export interface SealedFoodDeps {
  store: FoodStore
  audienceId: string
  blobs: SealedBlobs
  cipher: PhotoCipher
  /** What an assistant put in for いつもの食べ物 (food-inbox.ts). */
  inbox?: FoodInbox
  now?: () => number
  newId?: () => string
}

const invalid = () => say('sealed-sleep-settings.record-refused')
const notFound = () => say('sealed-food.not-found')
const changed = () => say('sealed-food.changed')

export function createSealedFood(deps: SealedFoodDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new FoodEntries(deps.store, deps.audienceId)
  const photos = new RecordPhotos(entries, {
    blobs: deps.blobs,
    cipher: deps.cipher,
    now,
    newId,
    notFound: notFound(),
  })

  /** A page of the records of a kind: the newest day first. */
  async function list(kind: FoodKind, page: ListPage): Promise<FoodView[]> {
    await entries.refresh()
    return pageOf(entries.sorted(kind), page).map(([id, e]) =>
      foodViewOf(id, e.value, kind === 'cooking'),
    )
  }

  /** Records a meal or a cooking; refused when a field is not valid. */
  async function create(kind: FoodKind, input: object): Promise<FoodView> {
    const cooking = kind === 'cooking'
    const fields = fieldsOf(cooking, input as Record<string, unknown>, false)
    if (!fields || !eatenSomething(fields)) throw new RecordRefused(invalid())
    const id = newId()
    await entries.refresh()
    return entries.change(() => {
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
        result: () => foodViewOf(id, record, cooking),
      }
    })
  }

  /** Changes the fields given of a record; the others stay. */
  async function update(
    kind: FoodKind,
    id: string,
    input: object,
  ): Promise<FoodView> {
    const cooking = kind === 'cooking'
    const fields = fieldsOf(cooking, input as Record<string, unknown>, true)
    if (!fields || !Object.keys(fields).length)
      throw new RecordRefused(invalid())
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.ofKind(kind, id)
      if (!entry) return refusedPlan(notFound())
      const record: StoredFood = {
        ...entry.value,
        ...fields,
        updatedAt: nextUpdated(now(), entry.value.updatedAt),
      }
      if (!eatenSomething(record)) return refusedPlan(invalid())
      return {
        changes: [rewrite(id, entry, record)],
        result: () => foodViewOf(id, record, cooking),
      }
    })
  }

  /**
   * Deletes a record and its photos, unless it changed since
   * `expectedUpdatedAt` (another tab edited it): what was not seen is not
   * deleted. The photos' bytes go last, once no record lists them.
   */
  async function remove(
    kind: FoodKind,
    id: string,
    /** The `updatedAt` of the record as it was shown: always compared. */
    expectedUpdatedAt: string,
  ): Promise<void> {
    const expected = Date.parse(expectedUpdatedAt)
    if (Number.isNaN(expected)) throw new RecordRefused(invalid())
    await entries.refresh()
    const gone = await entries.change(() => {
      const entry = entries.ofKind(kind, id)
      if (!entry) return refusedPlan(notFound())
      if (entry.value.updatedAt !== expected) return refusedPlan(changed())
      return {
        changes: [{ id, kind: entry.kind, expectedVersion: entry.version }],
        result: () => entry.value.photos,
      }
    })
    await photos.forget(gone)
  }

  const foodItems = createSealedFoodItems({
    store: deps.store,
    audienceId: deps.audienceId,
    now,
  })
  const items = {
    ...foodItems,
    /** Moves what came to the inbox into them: how many were added. */
    moveInbox: async () =>
      deps.inbox ? moveFoodInbox(foodItems, deps.inbox) : 0,
  }

  return {
    /** いつもの食べ物, kept beside the meals. */
    items,
    list,
    create,
    update,
    remove,
    addPhoto: (kind: FoodKind, id: string, image: Blob): Promise<PhotoView> =>
      photos.add((r) => entries.ofKind(kind, r), id, image),
    removePhoto: (kind: FoodKind, id: string, photoId: string) =>
      photos.remove((r) => entries.ofKind(kind, r), id, photoId),
    photoUrl: (url: string) => photos.url(url),
  }
}

export type SealedFood = ReturnType<typeof createSealedFood>
