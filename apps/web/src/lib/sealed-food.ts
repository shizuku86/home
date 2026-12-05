import type { Sodium } from '@shizuku86/e2ee'

// Meal and cooking records, encrypted (docs/e2ee-design.md stage 7). Each
// record is one encrypted item, of kind `meal` or `cooking`, in an audience
// only its owner reads. Its photos are encrypted blobs: each has its own
// key, kept inside the record, so whoever reads the record can open its
// photos, and the server keeps bytes it cannot read.
//
// `createSealedFood` answers the requests the meals page sent to the
// plaintext API (apps/api/src/meals.ts), with the same answers, from the
// encrypted items, here in the browser.

export const MEAL_KIND = 4
export const COOKING_KIND = 5
export type FoodKind = 'meals' | 'cooking'
type KindCode = typeof MEAL_KIND | typeof COOKING_KIND
const codeOf = (kind: FoodKind): KindCode =>
  kind === 'meals' ? MEAL_KIND : COOKING_KIND

export interface StoredPhoto {
  /** The blob's id (`/api/v1/blobs/{id}`). */
  id: string
  /** The blob's key, base64. */
  key: string
  type: string
  /** The plaintext photo it was moved from, so a second move reuses it. */
  from?: string
}

export interface StoredFood {
  schema: 1
  content: string
  amount: number
  recordedOn: string
  recipe?: string
  timesEaten?: number
  photos: StoredPhoto[]
  createdAt: number
  updatedAt: number
}

export interface FoodPhotoView {
  id: string
  /** `sealed-photo:<record>/<photo>`: opened by `photoUrl`. */
  url: string
}

export interface FoodView {
  id: string
  photos: FoodPhotoView[]
  content: string
  amount: number
  recordedOn: string
  createdAt: string
  updatedAt: string
  recipe?: string
  timesEaten?: number
  costPerMeal?: number | null
}

export interface FoodStore {
  readAudience: (audienceId: string) => Promise<{
    items: {
      id: string
      kind: number
      version: bigint
      state: number
      json: string
    }[]
    problems: { missing: string[]; mismatched: string[]; unlisted: string[] }
  }>
  writeItems: (
    audienceId: string,
    writes: {
      kind: KindCode
      id?: string
      json?: string
      expectedVersion?: bigint
    }[],
  ) => Promise<string[]>
}

/** The encrypted photos on the server (`/api/v1/blobs`). */
export interface FoodBlobs {
  put: (id: string, bytes: Uint8Array) => Promise<void>
  get: (id: string) => Promise<Uint8Array>
  remove: (id: string) => Promise<void>
}

/** Encrypts one photo under a key of its own. */
export interface PhotoCipher {
  seal: (bytes: Uint8Array, ad: string) => { key: string; data: Uint8Array }
  open: (key: string, data: Uint8Array, ad: string) => Uint8Array
}

/** What the server altered or held back (8.5): the records are not used. */
export class FoodTampered extends Error {}

export type FoodResponse = { status: number; json?: unknown }

/** Binds a blob to its id and type: the server cannot swap or relabel it. */
export const photoAd = (id: string, type: string) =>
  `shizuku86/photo/v1\n${id}\n${type}`

export function photoCipher(sodium: Sodium): PhotoCipher {
  const npub = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES
  return {
    seal(bytes, ad) {
      const key = sodium.crypto_aead_xchacha20poly1305_ietf_keygen()
      const nonce = sodium.randombytes_buf(npub)
      const sealed = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        bytes,
        ad,
        null,
        nonce,
        key,
      )
      const data = new Uint8Array(npub + sealed.length)
      data.set(nonce)
      data.set(sealed, npub)
      return {
        key: sodium.to_base64(key, sodium.base64_variants.ORIGINAL),
        data,
      }
    },
    open(key, data, ad) {
      return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        data.subarray(npub),
        ad,
        data.subarray(0, npub),
        sodium.from_base64(key, sodium.base64_variants.ORIGINAL),
      )
    },
  }
}

/** Photos one record can have (as the API). */
export const photosPerRecord = 6
/** The largest photo taken (as the API). */
export const maxPhotoBytes = 5 * 1024 * 1024

/** What the bytes really are, from their first bytes (as the API). */
export function sniffPhotoType(bytes: Uint8Array) {
  const starts = (...values: number[]) =>
    values.every((value, index) => bytes[index] === value)
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.slice(from, to))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

const photoTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

function isDate(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = [match[1], match[2], match[3]].map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

const isInt = (value: unknown, max: number): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= max

/** A text as the API takes it: trimmed, then 1 to `max` characters. */
function textOf(value: unknown, max: number) {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text.length >= 1 && text.length <= max ? text : undefined
}

type Fields = Pick<
  StoredFood,
  'content' | 'amount' | 'recordedOn' | 'recipe' | 'timesEaten'
>

/**
 * The fields of a request body, as the API's schemas take them: unknown
 * keys are dropped; `partial` allows any of them to be left out.
 */
export function fieldsOf(
  cooking: boolean,
  body: Record<string, unknown>,
  partial: boolean,
): Partial<Fields> | undefined {
  const out: Partial<Fields> = {}
  const rules: [keyof Fields, (value: unknown) => unknown][] = [
    ['content', (v) => textOf(v, 5000)],
    ['amount', (v) => (isInt(v, 100_000_000) ? v : undefined)],
    ['recordedOn', (v) => (isDate(v) ? v : undefined)],
    ...(cooking
      ? ([
          ['recipe', (v: unknown) => textOf(v, 20000)],
          ['timesEaten', (v: unknown) => (isInt(v, 100000) ? v : undefined)],
        ] as [keyof Fields, (value: unknown) => unknown][])
      : []),
  ]
  for (const [key, rule] of rules) {
    if (!(key in body) || body[key] === undefined) {
      if (partial) continue
      return undefined
    }
    const value = rule(body[key])
    if (value === undefined) return undefined
    ;(out as Record<string, unknown>)[key] = value
  }
  return out
}

export function parseStoredFood(json: string, cooking: boolean): StoredFood {
  const value = JSON.parse(json) as Partial<StoredFood>
  const fields = fieldsOf(cooking, value, false)
  const photos = Array.isArray(value.photos) ? value.photos : undefined
  if (
    value.schema !== 1 ||
    !fields ||
    !photos ||
    photos.length > photosPerRecord ||
    !photos.every(
      (p: Partial<StoredPhoto>) =>
        typeof p.id === 'string' &&
        typeof p.key === 'string' &&
        typeof p.type === 'string' &&
        photoTypes.has(p.type) &&
        (p.from === undefined || typeof p.from === 'string'),
    ) ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new FoodTampered('a stored food record is not readable')
  return {
    schema: 1,
    ...(fields as Fields),
    photos: photos.map((p) => ({
      id: p.id,
      key: p.key,
      type: p.type,
      ...(p.from === undefined ? {} : { from: p.from }),
    })),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}

const isoOf = (ms: number) => new Date(ms).toISOString()

export function foodViewOf(
  id: string,
  record: StoredFood,
  cooking: boolean,
): FoodView {
  return {
    id,
    photos: record.photos.map((photo) => ({
      id: photo.id,
      url: `sealed-photo:${id}/${photo.id}`,
    })),
    content: record.content,
    amount: record.amount,
    recordedOn: record.recordedOn,
    createdAt: isoOf(record.createdAt),
    updatedAt: isoOf(record.updatedAt),
    ...(cooking
      ? {
          recipe: record.recipe,
          timesEaten: record.timesEaten,
          costPerMeal:
            record.timesEaten === 0
              ? null
              : record.amount / (record.timesEaten ?? 1),
        }
      : {}),
  }
}

const answer = (status: number, json?: unknown): FoodResponse => ({
  status,
  json,
})
const fail = (status: number, error: string) => answer(status, { error })
const invalid = () => fail(400, 'Invalid request')
const notFound = () => fail(404, 'Not found')

type Entry = { version: bigint; kind: KindCode; record: StoredFood }
type Change = {
  id: string
  kind: KindCode
  expectedVersion: bigint
  record: StoredFood
}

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
  let records = new Map<string, Entry>()
  let loaded: Promise<void> | undefined
  let reading: Promise<void> | undefined

  async function reload() {
    const content = await deps.store.readAudience(deps.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new FoodTampered(
        'the stored food records do not match their signed index',
      )
    const next = new Map<string, Entry>()
    for (const item of content.items) {
      if (item.kind !== MEAL_KIND && item.kind !== COOKING_KIND) continue
      if (item.state !== 1) continue
      next.set(item.id, {
        version: item.version,
        kind: item.kind,
        record: parseStoredFood(item.json, item.kind === COOKING_KIND),
      })
    }
    records = next
  }

  function ensureLoaded() {
    loaded ??= reload().catch((cause: unknown) => {
      loaded = undefined
      throw cause
    })
    return loaded
  }

  /** Reads again before each request: another tab may have written. */
  function refresh() {
    if (!reading) {
      loaded = undefined
      const current = ensureLoaded().finally(() => {
        if (reading === current) reading = undefined
      })
      reading = current
    }
    return reading
  }

  /** Writes what `plan` returns; on a conflict, reads and plans again. */
  async function change(
    plan: () => { changes: Change[]; result: () => FoodResponse },
  ): Promise<FoodResponse> {
    await ensureLoaded()
    for (let attempt = 1; ; attempt++) {
      const { changes, result } = plan()
      if (changes.length === 0) return result()
      try {
        await deps.store.writeItems(
          deps.audienceId,
          changes.map((c) => ({
            kind: c.kind,
            id: c.id,
            json: JSON.stringify(c.record),
            expectedVersion: c.expectedVersion,
          })),
        )
      } catch (cause) {
        loaded = undefined
        const conflict = (cause as { status?: number }).status === 409
        await ensureLoaded()
        if (conflict && attempt < 3) continue
        throw cause
      }
      for (const c of changes)
        records.set(c.id, {
          version: c.expectedVersion + 1n,
          kind: c.kind,
          record: c.record,
        })
      return result()
    }
  }

  const nextUpdated = (previous: number) => Math.max(now(), previous + 1)

  function entryOf(kind: FoodKind, id: string) {
    const entry = records.get(id)
    return entry?.kind === codeOf(kind) ? entry : undefined
  }

  /** As the API: newest day first, then the latest made. */
  function list(kind: FoodKind, query: URLSearchParams) {
    const limit = Number(query.get('limit') ?? 50)
    const offset = Number(query.get('offset') ?? 0)
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isInteger(offset) ||
      offset < 0 ||
      offset > 1_000_000
    )
      return invalid()
    const code = codeOf(kind)
    const sorted = [...records.entries()]
      .filter(([, e]) => e.kind === code)
      .sort(([aId, a], [bId, b]) => {
        const byDay = b.record.recordedOn.localeCompare(a.record.recordedOn)
        if (byDay) return byDay
        const byCreated = b.record.createdAt - a.record.createdAt
        if (byCreated) return byCreated
        return aId < bId ? 1 : aId > bId ? -1 : 0
      })
    return answer(
      200,
      sorted
        .slice(offset, offset + limit)
        .map(([id, e]) => foodViewOf(id, e.record, kind === 'cooking')),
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
        changes: [{ id, kind: codeOf(kind), expectedVersion: 0n, record }],
        result: () => answer(201, foodViewOf(id, record, cooking)),
      }
    })
  }

  function patch(kind: FoodKind, id: string, body: Record<string, unknown>) {
    const cooking = kind === 'cooking'
    const fields = fieldsOf(cooking, body, true)
    if (!fields || !Object.keys(fields).length) return invalid()
    return change(() => {
      const entry = entryOf(kind, id)
      if (!entry) return { changes: [], result: notFound }
      const record: StoredFood = {
        ...entry.record,
        ...fields,
        updatedAt: nextUpdated(entry.record.updatedAt),
      }
      return {
        changes: [
          { id, kind: entry.kind, expectedVersion: entry.version, record },
        ],
        result: () => answer(200, foodViewOf(id, record, cooking)),
      }
    })
  }

  /** `POST /{id}/photos`: the image, encrypted and kept, then listed. */
  async function addPhoto(kind: FoodKind, id: string, image: Blob) {
    await refresh()
    if (!entryOf(kind, id)) return notFound()
    if (image.size > maxPhotoBytes) return fail(413, 'Photo too large')
    const bytes = new Uint8Array(await image.arrayBuffer())
    const type = sniffPhotoType(bytes)
    if (!type) return fail(415, 'Not a JPEG, PNG or WebP image')
    if (entryOf(kind, id)!.record.photos.length >= photosPerRecord)
      return fail(409, 'Too many photos')
    const photoId = newId()
    const sealed = deps.cipher.seal(bytes, photoAd(photoId, type))
    await deps.blobs.put(photoId, sealed.data)
    const photo: StoredPhoto = { id: photoId, key: sealed.key, type }
    opened.set(photoId, Promise.resolve(urlOf(bytes, type)))
    const result = await change(() => {
      const entry = entryOf(kind, id)
      if (!entry) return { changes: [], result: notFound }
      if (entry.record.photos.length >= photosPerRecord)
        return { changes: [], result: () => fail(409, 'Too many photos') }
      const record: StoredFood = {
        ...entry.record,
        photos: [...entry.record.photos, photo],
        updatedAt: nextUpdated(entry.record.updatedAt),
      }
      return {
        changes: [
          { id, kind: entry.kind, expectedVersion: entry.version, record },
        ],
        result: () =>
          answer(201, { id: photoId, url: `sealed-photo:${id}/${photoId}` }),
      }
    }).catch(async (cause: unknown) => {
      await deps.blobs.remove(photoId).catch(() => undefined)
      throw cause
    })
    if (result.status !== 201)
      await deps.blobs.remove(photoId).catch(() => undefined)
    return result
  }

  /** `DELETE /{id}/photos/{photoId}`. */
  async function removePhoto(kind: FoodKind, id: string, photoId: string) {
    await refresh()
    const result = await change(() => {
      const entry = entryOf(kind, id)
      if (!entry?.record.photos.some((p) => p.id === photoId))
        return { changes: [], result: notFound }
      const record: StoredFood = {
        ...entry.record,
        photos: entry.record.photos.filter((p) => p.id !== photoId),
        updatedAt: nextUpdated(entry.record.updatedAt),
      }
      return {
        changes: [
          { id, kind: entry.kind, expectedVersion: entry.version, record },
        ],
        result: () => answer(204),
      }
    })
    // The bytes last: listed nowhere now, they are only kept space.
    if (result.status === 204)
      await deps.blobs.remove(photoId).catch(() => undefined)
    return result
  }

  const urlOf = (bytes: Uint8Array, type: string) =>
    URL.createObjectURL(new Blob([bytes.slice().buffer], { type }))
  /** Photos opened in this tab, by blob id. */
  const opened = new Map<string, Promise<string>>()

  /** A `sealed-photo:` URL, as one an <img> shows. */
  async function photoUrl(url: string) {
    const match = /^sealed-photo:([^/]+)\/([^/]+)$/.exec(url)
    if (!match) throw new Error('Not a sealed photo')
    const [, recordId, photoId] = match
    const kept = opened.get(photoId)
    if (kept) return kept
    await ensureLoaded()
    const photo = records
      .get(recordId)
      ?.record.photos.find((p) => p.id === photoId)
    if (!photo) throw new Error('Not found')
    const pending = deps.blobs.get(photoId).then((data) => {
      const bytes = deps.cipher.open(
        photo.key,
        data,
        photoAd(photo.id, photo.type),
      )
      return urlOf(bytes, photo.type)
    })
    opened.set(photoId, pending)
    pending.catch(() => opened.delete(photoId))
    return pending
  }

  /**
   * Answers one request of the meals or cooking API (`path` below
   * `/api/v1/{kind}`, query included), as apps/api/src/meals.ts would.
   */
  async function request(
    kind: FoodKind,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<FoodResponse> {
    await refresh()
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
        const entry = entryOf(kind, id)
        return entry
          ? answer(200, foodViewOf(id, entry.record, kind === 'cooking'))
          : notFound()
      }
      if (method === 'PATCH') return patch(kind, id, input)
    }
    return notFound()
  }

  /** Every record, for the move's check. */
  async function everything() {
    await refresh()
    return new Map([...records].map(([id, e]) => [id, e]))
  }

  return {
    request,
    addPhoto,
    removePhoto,
    photoUrl,
    all: everything,
  }
}

export type SealedFood = ReturnType<typeof createSealedFood>
