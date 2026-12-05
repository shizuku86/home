import {
  COOKING_KIND,
  MEAL_KIND,
  photoAd,
  parseStoredFood,
} from './sealed-food'
import type {
  FoodBlobs,
  FoodKind,
  FoodStore,
  PhotoCipher,
  StoredFood,
  StoredPhoto,
} from './sealed-food'

// Moves the plaintext meal and cooking records and their photos into
// encrypted storage (docs/e2ee-design.md stage 7), as soon as the keys are
// open: nothing is asked of the user. Each photo is read, encrypted under
// a key of its own and sent as a blob; the record keeps the key. The
// server deletes the plaintext rows and images as it records the move.

export interface FoodMoveState {
  sealed: boolean
  audienceId: string | null
  /** Raised by every change to the records and photos (see the API). */
  revision: number
  /** Moved, and the plaintext images deleted too. */
  finished: boolean
}

/** A record as the plaintext API answers it. */
export interface PlainFood {
  id: string
  photos: { id: string; url: string }[]
  content: string
  amount: number
  recordedOn: string
  createdAt: string
  updatedAt: string
  recipe?: string
  timesEaten?: number
}

export interface FoodMoveDeps {
  store: FoodStore
  blobs: FoodBlobs
  cipher: PhotoCipher
  /** GET /api/v1/food/sealed. */
  state: () => Promise<FoodMoveState>
  /** One page of plaintext records (GET /api/v1/{kind}). */
  page: (kind: FoodKind, offset: number) => Promise<PlainFood[]>
  /** A plaintext photo's image (GET /api/v1/photos/{id}). */
  photo: (id: string) => Promise<{ bytes: Uint8Array; type: string }>
  /** The audience to write to (kept in the vault before anything). */
  audience: () => Promise<string>
  /** POST /api/v1/food/sealed: false when the records changed meanwhile. */
  markSealed: (move: {
    audienceId: string
    revision: number
  }) => Promise<boolean>
  newId?: () => string
}

/** The records changed while they were moved: move them again. */
export class FoodMoveConflict extends Error {}

const PAGE = 100

/** The fields both sides keep, with photos by the plaintext photo id. */
function sameRecord(a: StoredFood, b: StoredFood) {
  return (
    a.content === b.content &&
    a.amount === b.amount &&
    a.recordedOn === b.recordedOn &&
    a.recipe === b.recipe &&
    a.timesEaten === b.timesEaten &&
    a.createdAt === b.createdAt &&
    a.updatedAt === b.updatedAt &&
    a.photos.length === b.photos.length &&
    a.photos.every(
      (p, i) =>
        p.id === b.photos[i].id &&
        p.key === b.photos[i].key &&
        p.type === b.photos[i].type &&
        p.from === b.photos[i].from,
    )
  )
}

/**
 * Runs the move once. Resolves with the audience the records are in now,
 * or throws (FoodMoveConflict when they changed meanwhile: nothing is
 * lost, and the next run sends only what differs, photos included).
 */
export async function moveFood(deps: FoodMoveDeps): Promise<string> {
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const before = await deps.state()
  if (before.sealed && before.audienceId) {
    // Recorded, but the plaintext images not all deleted (the request
    // failed after recording): recording it again deletes the rest.
    if (
      !before.finished &&
      !(await deps.markSealed({
        audienceId: before.audienceId,
        revision: before.revision,
      }))
    )
      throw new FoodMoveConflict()
    return before.audienceId
  }

  const plain: { kind: FoodKind; view: PlainFood }[] = []
  for (const kind of ['meals', 'cooking'] as const)
    for (let offset = 0; ; offset += PAGE) {
      const page = await deps.page(kind, offset)
      plain.push(...page.map((view) => ({ kind, view })))
      if (page.length < PAGE) break
    }

  const audienceId = await deps.audience()
  const read = async () => {
    const content = await deps.store.readAudience(audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new Error('the moved food records do not match their index')
    return new Map(
      content.items
        .filter((i) => i.kind === MEAL_KIND || i.kind === COOKING_KIND)
        .map((i) => [i.id, i]),
    )
  }

  const existing = await read()
  const wanted = new Map<string, { code: 4 | 5; record: StoredFood }>()
  const writes: {
    kind: 4 | 5
    id: string
    json?: string
    expectedVersion: bigint
  }[] = []
  for (const { kind, view } of plain) {
    const code = kind === 'meals' ? MEAL_KIND : COOKING_KIND
    const item = existing.get(view.id)
    if (item && (item.state !== 1 || item.kind !== code))
      throw new Error('a moved food record cannot be written again')
    const earlier = item
      ? parseStoredFood(item.json, code === COOKING_KIND)
      : undefined
    // A photo an earlier run sent is used again, not sent twice.
    const photos: StoredPhoto[] = []
    for (const photo of view.photos) {
      const sent = earlier?.photos.find((p) => p.from === photo.id)
      if (sent) {
        photos.push(sent)
        continue
      }
      const { bytes, type } = await deps.photo(photo.id)
      const id = newId()
      const sealed = deps.cipher.seal(bytes, photoAd(id, type))
      await deps.blobs.put(id, sealed.data)
      photos.push({ id, key: sealed.key, type, from: photo.id })
    }
    const record: StoredFood = {
      schema: 1,
      content: view.content,
      amount: view.amount,
      recordedOn: view.recordedOn,
      ...(kind === 'cooking'
        ? { recipe: view.recipe, timesEaten: view.timesEaten }
        : {}),
      photos,
      createdAt: Date.parse(view.createdAt),
      updatedAt: Date.parse(view.updatedAt),
    }
    wanted.set(view.id, { code, record })
    if (earlier && sameRecord(earlier, record)) continue
    writes.push({
      kind: code,
      id: view.id,
      json: JSON.stringify(record),
      expectedVersion: item?.version ?? 0n,
    })
  }
  // Gone from the plaintext records since an earlier run sent them.
  for (const [id, item] of existing)
    if (item.state === 1 && !wanted.has(id))
      writes.push({
        kind: item.kind as 4 | 5,
        id,
        expectedVersion: item.version,
      })
  if (writes.length) await deps.store.writeItems(audienceId, writes)

  // Read back and compare every record before switching.
  const moved = await read()
  for (const [id, { code, record }] of wanted) {
    const item = moved.get(id)
    if (
      !item ||
      item.state !== 1 ||
      item.kind !== code ||
      !sameRecord(parseStoredFood(item.json, code === COOKING_KIND), record)
    )
      throw new Error('a moved food record does not match')
  }
  for (const [id, item] of moved)
    if (item.state === 1 && !wanted.has(id))
      throw new Error('an extra food record was moved')

  const marked = await deps.markSealed({
    audienceId,
    revision: before.revision,
  })
  if (!marked) throw new FoodMoveConflict()
  return audienceId
}
