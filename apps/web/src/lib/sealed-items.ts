// Items (日用品・食品), encrypted (docs/e2ee-design.md stage 8). Each item
// is one encrypted item, of kind `trackedItem`, in an audience only its
// owner reads. `createSealedItems` answers the requests the items page sent
// to the plaintext API (apps/api/src/items.ts), with the same answers, from
// the encrypted items, here in the browser.

export const ITEM_KIND = 7

const statuses = ['active', 'consumed', 'discarded'] as const
type Status = (typeof statuses)[number]

export interface StoredItem {
  schema: 1
  name: string
  category: string | null
  notes: string | null
  startedAt: number | null
  lifetimeDays: number | null
  expiresAt: number | null
  reminderLeadDays: number
  status: Status
  remindAt: number | null
  notifiedAt: number | null
  createdAt: number
  updatedAt: number
}

/** An item as the API answers it. */
export interface ItemView {
  id: string
  name: string
  category: string | null
  notes: string | null
  startedAt: string | null
  lifetimeDays: number | null
  expiresAt: string | null
  reminderLeadDays: number
  status: Status
  remindAt: string | null
  notifiedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ItemsStore {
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
      kind: typeof ITEM_KIND
      id?: string
      json?: string
      expectedVersion?: bigint
    }[],
  ) => Promise<string[]>
}

/** What the server altered or held back (8.5): the items are not used. */
export class ItemsTampered extends Error {}

export type ItemsResponse = { status: number; json?: unknown }

const day = 86_400_000
const iso = (value: number | null) =>
  value === null ? null : new Date(value).toISOString()

export function itemViewOf(id: string, item: StoredItem): ItemView {
  return {
    id,
    name: item.name,
    category: item.category,
    notes: item.notes,
    startedAt: iso(item.startedAt),
    lifetimeDays: item.lifetimeDays,
    expiresAt: iso(item.expiresAt),
    reminderLeadDays: item.reminderLeadDays,
    status: item.status,
    remindAt: iso(item.remindAt),
    notifiedAt: iso(item.notifiedAt),
    createdAt: new Date(item.createdAt).toISOString(),
    updatedAt: new Date(item.updatedAt).toISOString(),
  }
}

/** A time as the API takes it: ISO 8601 with a zone; undefined if not. */
function timeOf(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-](\d{2}):(\d{2}))$/.exec(
      value,
    )
  if (!match) return undefined
  const part = (index: number) => Number(match[index] ?? 0)
  const [year, month, date] = [part(1), part(2), part(3)]
  const calendar = new Date(Date.UTC(year, month - 1, date))
  if (
    calendar.getUTCMonth() !== month - 1 ||
    calendar.getUTCDate() !== date ||
    part(4) > 23 ||
    part(5) > 59 ||
    part(6) > 59 ||
    part(8) > 23 ||
    part(9) > 59
  )
    return undefined
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? undefined : ms
}

const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max

/** A text as the API takes it: trimmed, then `min` to `max` characters. */
function textOf(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text.length >= min && text.length <= max ? text : undefined
}

type Fields = Omit<
  StoredItem,
  'schema' | 'remindAt' | 'notifiedAt' | 'createdAt' | 'updatedAt'
>
const fieldNames = [
  'name',
  'category',
  'notes',
  'startedAt',
  'lifetimeDays',
  'expiresAt',
  'reminderLeadDays',
  'status',
] as const

/** One field as the API's schema takes it; undefined when refused. */
function fieldOf(
  key: (typeof fieldNames)[number],
  value: unknown,
): { value: unknown } | undefined {
  const nullable = (rule: (v: unknown) => unknown) =>
    value === null ? { value: null } : wrap(rule(value))
  const wrap = (v: unknown) => (v === undefined ? undefined : { value: v })
  switch (key) {
    case 'name':
      return wrap(textOf(value, 1, 300))
    case 'category':
      return nullable((v) => textOf(v, 1, 100))
    case 'notes':
      return nullable((v) => textOf(v, 0, 5000))
    case 'startedAt':
    case 'expiresAt':
      return nullable(timeOf)
    case 'lifetimeDays':
      return nullable((v) => (isInt(v, 1, 36500) ? v : undefined))
    case 'reminderLeadDays':
      return wrap(isInt(value, 0, 36500) ? value : undefined)
    case 'status':
      return wrap(
        typeof value === 'string' &&
          (statuses as readonly string[]).includes(value)
          ? value
          : undefined,
      )
  }
}

/**
 * The fields of a body, as the API's strict schemas take them: an unknown
 * key is refused; a POST fills in the defaults.
 */
export function itemFieldsOf(
  body: Record<string, unknown>,
  partial: boolean,
): Partial<Fields> | undefined {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(body))
    if (!(fieldNames as readonly string[]).includes(key)) return undefined
  for (const key of fieldNames) {
    if (!(key in body) || body[key] === undefined) continue
    const field = fieldOf(key, body[key])
    if (!field) return undefined
    out[key] = field.value
  }
  if (partial) return out
  if (out.name === undefined) return undefined
  return {
    category: null,
    notes: null,
    startedAt: null,
    lifetimeDays: null,
    expiresAt: null,
    reminderLeadDays: 0,
    status: 'active',
    ...out,
  }
}

/** When to remind, as the API: undefined when it cannot be worked out. */
export function remindAtOf(input: Fields): number | null | undefined {
  if (input.lifetimeDays !== null && input.startedAt === null) return undefined
  const deadlines = [
    input.expiresAt,
    input.startedAt === null || input.lifetimeDays === null
      ? null
      : input.startedAt + input.lifetimeDays * day,
  ].filter((v): v is number => v !== null)
  return deadlines.length
    ? Math.min(...deadlines) - input.reminderLeadDays * day
    : null
}

const nullableNumber = (v: unknown) => v === null || typeof v === 'number'

export function parseStoredItem(json: string): StoredItem {
  const value = JSON.parse(json) as Partial<StoredItem>
  if (
    value.schema !== 1 ||
    typeof value.name !== 'string' ||
    !(value.category === null || typeof value.category === 'string') ||
    !(value.notes === null || typeof value.notes === 'string') ||
    !nullableNumber(value.startedAt) ||
    !nullableNumber(value.lifetimeDays) ||
    !nullableNumber(value.expiresAt) ||
    typeof value.reminderLeadDays !== 'number' ||
    !(statuses as readonly unknown[]).includes(value.status) ||
    !nullableNumber(value.remindAt) ||
    !nullableNumber(value.notifiedAt) ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new ItemsTampered('a stored item is not readable')
  return {
    schema: 1,
    name: value.name,
    category: value.category ?? null,
    notes: value.notes ?? null,
    startedAt: value.startedAt ?? null,
    lifetimeDays: value.lifetimeDays ?? null,
    expiresAt: value.expiresAt ?? null,
    reminderLeadDays: value.reminderLeadDays,
    status: value.status as Status,
    remindAt: value.remindAt ?? null,
    notifiedAt: value.notifiedAt ?? null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}

const answer = (status: number, json?: unknown): ItemsResponse => ({
  status,
  json,
})
const fail = (status: number, error: string) => answer(status, { error })
const invalid = () => fail(400, 'Invalid request')
const notFound = () => fail(404, 'Not found')

type Entry = { version: bigint; item: StoredItem }
type Change = { id: string; expectedVersion: bigint; item?: StoredItem }

/** Changing one of these sets the reminder again (as the API). */
const scheduleKeys = [
  'startedAt',
  'lifetimeDays',
  'expiresAt',
  'reminderLeadDays',
  'status',
]

export interface SealedItemsDeps {
  store: ItemsStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

export function createSealedItems(deps: SealedItemsDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  let entries = new Map<string, Entry>()
  let loaded: Promise<void> | undefined
  let reading: Promise<void> | undefined

  async function reload() {
    const content = await deps.store.readAudience(deps.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new ItemsTampered(
        'the stored items do not match their signed index',
      )
    const next = new Map<string, Entry>()
    for (const item of content.items)
      if (item.kind === ITEM_KIND && item.state === 1)
        next.set(item.id, {
          version: item.version,
          item: parseStoredItem(item.json),
        })
    entries = next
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

  async function change(
    plan: () => { changes: Change[]; result: () => ItemsResponse },
  ): Promise<ItemsResponse> {
    await ensureLoaded()
    for (let attempt = 1; ; attempt++) {
      const { changes, result } = plan()
      if (changes.length === 0) return result()
      try {
        await deps.store.writeItems(
          deps.audienceId,
          changes.map((c) => ({
            kind: ITEM_KIND,
            id: c.id,
            json: c.item && JSON.stringify(c.item),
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
        if (c.item)
          entries.set(c.id, { version: c.expectedVersion + 1n, item: c.item })
        else entries.delete(c.id)
      return result()
    }
  }

  /** As the API: soonest reminder first, none last, then by ID. */
  function list(query: URLSearchParams) {
    const status = query.get('status')
    const due = query.get('due') ?? 'false'
    const limit = Number(query.get('limit') ?? 50)
    const offset = Number(query.get('offset') ?? 0)
    if (
      (status !== null && !(statuses as readonly string[]).includes(status)) ||
      (due !== 'true' && due !== 'false') ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isInteger(offset) ||
      offset < 0 ||
      offset > 1_000_000
    )
      return invalid()
    const at = now()
    const picked = [...entries.entries()]
      .filter(([, { item }]) => status === null || item.status === status)
      .filter(
        ([, { item }]) =>
          due === 'false' ||
          (item.status === 'active' &&
            item.remindAt !== null &&
            item.remindAt <= at &&
            item.notifiedAt === null),
      )
      .sort(([aId, a], [bId, b]) => {
        const ra = a.item.remindAt,
          rb = b.item.remindAt
        if ((ra === null) !== (rb === null)) return ra === null ? 1 : -1
        if (ra !== null && rb !== null && ra !== rb) return ra - rb
        return aId < bId ? -1 : aId > bId ? 1 : 0
      })
    return answer(
      200,
      picked
        .slice(offset, offset + limit)
        .map(([id, { item }]) => itemViewOf(id, item)),
    )
  }

  function create(body: Record<string, unknown>) {
    const fields = itemFieldsOf(body, false) as Fields | undefined
    if (!fields) return invalid()
    const remindAt = remindAtOf(fields)
    if (remindAt === undefined)
      return fail(400, 'lifetimeDays requires startedAt')
    const id = newId()
    return change(() => {
      const at = now()
      const item: StoredItem = {
        schema: 1,
        ...fields,
        remindAt,
        notifiedAt: null,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [{ id, expectedVersion: 0n, item }],
        result: () => answer(201, itemViewOf(id, item)),
      }
    })
  }

  function patch(id: string, body: Record<string, unknown>) {
    const fields = itemFieldsOf(body, true)
    if (!fields || !Object.keys(fields).length) return invalid()
    return change(() => {
      const entry = entries.get(id)
      if (!entry) return { changes: [], result: notFound }
      const merged = { ...entry.item, ...fields }
      const remindAt = remindAtOf(merged)
      if (remindAt === undefined)
        return {
          changes: [],
          result: () => fail(400, 'lifetimeDays requires startedAt'),
        }
      const reset = scheduleKeys.some((key) => key in fields)
      const item: StoredItem = {
        ...merged,
        remindAt,
        notifiedAt: reset ? null : entry.item.notifiedAt,
        updatedAt: now(),
      }
      return {
        changes: [{ id, expectedVersion: entry.version, item }],
        result: () => answer(200, itemViewOf(id, item)),
      }
    })
  }

  /** Marks a reminder that came as seen; seen again keeps the first time. */
  function acknowledge(id: string) {
    return change(() => {
      const entry = entries.get(id)
      const at = now()
      if (
        !entry ||
        entry.item.status !== 'active' ||
        entry.item.remindAt === null ||
        entry.item.remindAt > at
      )
        return { changes: [], result: () => fail(404, 'Due item not found') }
      const item: StoredItem = {
        ...entry.item,
        notifiedAt: entry.item.notifiedAt ?? at,
        updatedAt: at,
      }
      return {
        changes: [{ id, expectedVersion: entry.version, item }],
        result: () => answer(200, itemViewOf(id, item)),
      }
    })
  }

  function remove(id: string) {
    return change(() => {
      const entry = entries.get(id)
      if (!entry) return { changes: [], result: notFound }
      return {
        changes: [{ id, expectedVersion: entry.version }],
        result: () => answer(204),
      }
    })
  }

  /**
   * Answers one request of the items API (`path` below `/api/v1/items`,
   * query included), as apps/api/src/items.ts would.
   */
  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<ItemsResponse> {
    await refresh()
    const url = new URL(path || '/', 'https://items.invalid')
    const route = url.pathname.replace(/\/+$/, '')
    if (route === '' && method === 'GET') return list(url.searchParams)
    const input = (body ?? {}) as Record<string, unknown>
    if (typeof input !== 'object' || Array.isArray(input)) return invalid()
    if (route === '' && method === 'POST') return create(input)
    const ack = /^\/([^/]+)\/acknowledge$/.exec(route)
    if (ack && method === 'POST') return acknowledge(decodeURIComponent(ack[1]))
    const match = /^\/([^/]+)$/.exec(route)
    if (match) {
      const id = decodeURIComponent(match[1])
      if (id.length > 100) return invalid()
      if (method === 'GET') {
        const entry = entries.get(id)
        return entry ? answer(200, itemViewOf(id, entry.item)) : notFound()
      }
      if (method === 'PATCH') return patch(id, input)
      if (method === 'DELETE') return remove(id)
    }
    return notFound()
  }

  /** Every item, for the move's check. */
  async function everything() {
    await refresh()
    return new Map([...entries].map(([id, e]) => [id, e.item]))
  }

  return { request, all: everything }
}

export type SealedItems = ReturnType<typeof createSealedItems>
