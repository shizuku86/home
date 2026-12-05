// The sleep records in encrypted storage (docs/e2ee-design.md stage 6).
// Each record is one item of an audience only its owner reads, kept apart
// from the library's so a sleep press never conflicts with a book edit
// and never reads the books. Requests take the shape of the sleep records
// API that served the plaintext records (apps/api/src/sleep.ts), with the
// same rules, so the pages work on either.

export const SLEEP_KIND = 6

/** A record as stored (encrypted) in its item: version 1 of the format. */
export interface StoredSleep {
  schema: 1
  sleptAt: string | null
  wokeAt: string | null
  createdAt: number
  /** Raised by every change, so a change made from an older view is told. */
  updatedAt: number
}

export interface SleepView {
  id: string
  sleptAt: string | null
  wokeAt: string | null
  createdAt: string
  updatedAt: string
}

/** The parts of the encrypted store the sleep records use. */
export interface SleepStore {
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
      kind: 6
      id?: string
      json?: string
      expectedVersion?: bigint
    }[],
  ) => Promise<string[]>
}

export type SleepResponse = { status: number; json?: unknown }

/** What the server altered or held back (8.5): the records are not used. */
export class SleepTampered extends Error {}

/** The longest a night is taken to last (as the API). */
const day = 24 * 3_600_000

const isoOf = (ms: number) => new Date(ms).toISOString()

export function viewOf(id: string, record: StoredSleep): SleepView {
  return {
    id,
    sleptAt: record.sleptAt,
    wokeAt: record.wokeAt,
    createdAt: isoOf(record.createdAt),
    updatedAt: isoOf(record.updatedAt),
  }
}

/** A time as the API takes it: with an offset, kept in UTC. */
function timeOf(value: unknown): string | null | undefined {
  if (value === null) return null
  if (typeof value !== 'string') return undefined
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-](\d{2}):(\d{2}))$/.exec(
      value,
    )
  if (!match) return undefined
  const part = (index: number) => Number(match[index] ?? 0)
  const [year, month, date] = [part(1), part(2), part(3)]
  // A date that does not exist (2026-02-30) is refused, not rolled over.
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
  if (Number.isNaN(ms)) return undefined
  const iso = new Date(ms).toISOString()
  return /^\d{4}-/.test(iso) ? iso : undefined
}

const validTimes = (sleptAt: string | null, wokeAt: string | null) =>
  (sleptAt !== null || wokeAt !== null) &&
  (sleptAt === null ||
    wokeAt === null ||
    Date.parse(wokeAt) > Date.parse(sleptAt))

export function parseStored(json: string): StoredSleep {
  const value = JSON.parse(json) as Partial<StoredSleep>
  const sleptAt = timeOf(value.sleptAt ?? null)
  const wokeAt = timeOf(value.wokeAt ?? null)
  if (
    value.schema !== 1 ||
    sleptAt === undefined ||
    wokeAt === undefined ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new SleepTampered('a stored sleep record is not readable')
  return {
    schema: 1,
    sleptAt,
    wokeAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}

const answer = (status: number, json?: unknown): SleepResponse => ({
  status,
  json,
})
const fail = (status: number, error: string) => answer(status, { error })
const invalid = () => fail(400, 'Invalid request')

type Entry = { version: bigint; record: StoredSleep }
type Change = { id: string; expectedVersion: bigint; record?: StoredSleep }

/** The latest moment of a record, as the API orders and compares them. */
const latestOf = (r: StoredSleep) => (r.wokeAt ?? r.sleptAt) as string

export interface SealedSleepDeps {
  store: SleepStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

export function createSealedSleep(deps: SealedSleepDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  let records = new Map<string, Entry>()
  /** Items that are tombstones: their IDs are never used again. */
  let deleted = new Set<string>()
  let loaded: Promise<void> | undefined

  async function reload() {
    const content = await deps.store.readAudience(deps.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new SleepTampered(
        'the stored sleep records do not match their signed index',
      )
    const next = new Map<string, Entry>()
    const gone = new Set<string>()
    for (const item of content.items) {
      if (item.kind !== SLEEP_KIND) continue
      if (item.state !== 1) {
        gone.add(item.id)
        continue
      }
      next.set(item.id, {
        version: item.version,
        record: parseStored(item.json),
      })
    }
    records = next
    deleted = gone
  }

  function ensureLoaded() {
    loaded ??= reload().catch((cause: unknown) => {
      loaded = undefined
      throw cause
    })
    return loaded
  }

  /** A read started for this request; requests made meanwhile share it. */
  let reading: Promise<void> | undefined
  /**
   * Reads the records again before each request: another tab or device may
   * have added one (a new item does not conflict with changing another),
   * and おはよう must decide on what is stored now, as the API does. A
   * write made after this read still conflicts on the audience's index,
   * and is planned again.
   */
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

  /**
   * Runs `plan` on the current records and writes what it returns; on a
   * conflict (another tab or device wrote), reads again and plans again.
   */
  async function change(
    plan: () => { changes: Change[]; result: () => SleepResponse },
  ): Promise<SleepResponse> {
    await ensureLoaded()
    for (let attempt = 1; ; attempt++) {
      const { changes, result } = plan()
      if (changes.length === 0) return result()
      try {
        await deps.store.writeItems(
          deps.audienceId,
          changes.map((c) => ({
            kind: SLEEP_KIND,
            id: c.id,
            json: c.record && JSON.stringify(c.record),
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
      for (const c of changes) {
        if (c.record)
          records.set(c.id, {
            version: c.expectedVersion + 1n,
            record: c.record,
          })
        else {
          records.delete(c.id)
          deleted.add(c.id)
        }
      }
      return result()
    }
  }

  /** Newest first, as the API lists them. */
  function sorted() {
    return [...records.entries()].sort(([aId, a], [bId, b]) => {
      const byTime = latestOf(b.record).localeCompare(latestOf(a.record))
      if (byTime) return byTime
      const byCreated = b.record.createdAt - a.record.createdAt
      if (byCreated) return byCreated
      return aId < bId ? 1 : aId > bId ? -1 : 0
    })
  }

  /** Later than before, so a change in the same millisecond still counts. */
  const nextUpdated = (previous: number) => Math.max(now(), previous + 1)

  function list(query: URLSearchParams) {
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
    return answer(
      200,
      sorted()
        .slice(offset, offset + limit)
        .map(([id, e]) => viewOf(id, e.record)),
    )
  }

  function create(body: Record<string, unknown>) {
    const sleptAt = body.sleptAt === undefined ? null : timeOf(body.sleptAt)
    const wokeAt = body.wokeAt === undefined ? null : timeOf(body.wokeAt)
    if (sleptAt === undefined || wokeAt === undefined) return invalid()
    if (!validTimes(sleptAt, wokeAt)) return invalid()
    const id = newId()
    return change(() => {
      const at = now()
      const record: StoredSleep = {
        schema: 1,
        sleptAt,
        wokeAt,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [{ id, expectedVersion: 0n, record }],
        result: () => answer(201, viewOf(id, record)),
      }
    })
  }

  /**
   * おはよう: ends the latest night of the past day still without a waking
   * time, unless something was recorded after it; otherwise records the
   * waking time alone (as the API's POST /wake).
   */
  function wake(body: Record<string, unknown>) {
    const wokeAt = timeOf(body.wokeAt)
    if (!wokeAt) return invalid()
    const wokeMs = Date.parse(wokeAt)
    const id = newId()
    return change(() => {
      const all = [...records.entries()]
      const night = all
        .filter(([sid, { record: s }]) => {
          if (s.wokeAt !== null || s.sleptAt === null) return false
          const slept = Date.parse(s.sleptAt)
          if (!(slept < wokeMs && slept > wokeMs - day)) return false
          // Nothing recorded after the night began, at any time.
          return !all.some(
            ([rid, { record: r }]) =>
              rid !== sid && Date.parse(latestOf(r)) > slept,
          )
        })
        .sort(
          ([, a], [, b]) =>
            Date.parse(b.record.sleptAt!) - Date.parse(a.record.sleptAt!),
        )
        .at(0)
      if (night) {
        const [nightId, entry] = night
        const record: StoredSleep = {
          ...entry.record,
          wokeAt,
          updatedAt: nextUpdated(entry.record.updatedAt),
        }
        return {
          changes: [{ id: nightId, expectedVersion: entry.version, record }],
          result: () =>
            answer(200, { kind: 'completed', record: viewOf(nightId, record) }),
        }
      }
      const at = now()
      const record: StoredSleep = {
        schema: 1,
        sleptAt: null,
        wokeAt,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [{ id, expectedVersion: 0n, record }],
        result: () =>
          answer(201, { kind: 'created', record: viewOf(id, record) }),
      }
    })
  }

  /** Puts a waking time recorded alone into the night before it. */
  function merge(body: Record<string, unknown>) {
    const { nightId, wakeId } = body
    if (
      typeof nightId !== 'string' ||
      typeof wakeId !== 'string' ||
      !nightId ||
      !wakeId
    )
      return invalid()
    let seen: { night: number; wake: number } | undefined
    return change(() => {
      const night = records.get(nightId)
      const awake = records.get(wakeId)
      if (!night || !awake || nightId === wakeId)
        return { changes: [], result: () => fail(404, 'Not found') }
      // A retry after a conflict: only the records as first read.
      if (
        seen &&
        (seen.night !== night.record.updatedAt ||
          seen.wake !== awake.record.updatedAt)
      )
        return { changes: [], result: () => fail(409, 'Changed') }
      seen = { night: night.record.updatedAt, wake: awake.record.updatedAt }
      const n = night.record,
        w = awake.record
      if (
        !n.sleptAt ||
        n.wokeAt ||
        !w.wokeAt ||
        w.sleptAt ||
        !(Date.parse(w.wokeAt) > Date.parse(n.sleptAt)) ||
        Date.parse(w.wokeAt) - Date.parse(n.sleptAt) >= day
      )
        return {
          changes: [],
          result: () => fail(400, 'These records are not one night'),
        }
      const from = Date.parse(n.sleptAt),
        to = Date.parse(w.wokeAt)
      const between = (time: string | null) =>
        time !== null && Date.parse(time) > from && Date.parse(time) < to
      // One night: nothing else recorded between the two times.
      const crowded = [...records.entries()].some(
        ([id, { record: r }]) =>
          id !== nightId &&
          id !== wakeId &&
          (between(r.sleptAt) || between(r.wokeAt)),
      )
      if (crowded) return { changes: [], result: () => fail(409, 'Changed') }
      const record: StoredSleep = {
        ...n,
        wokeAt: w.wokeAt,
        updatedAt: nextUpdated(n.updatedAt),
      }
      return {
        changes: [
          { id: nightId, expectedVersion: night.version, record },
          { id: wakeId, expectedVersion: awake.version },
        ],
        result: () => answer(200, viewOf(nightId, record)),
      }
    })
  }

  function get(id: string) {
    const entry = records.get(id)
    return entry
      ? answer(200, viewOf(id, entry.record))
      : fail(404, 'Not found')
  }

  /** `expectedUpdatedAt` as the API takes it, or null for none. */
  function expectedOf(value: unknown): number | null | undefined {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string') return undefined
    const ms = Date.parse(value)
    return Number.isNaN(ms) ? undefined : ms
  }

  function patch(id: string, body: Record<string, unknown>) {
    if (!('sleptAt' in body) || !('wokeAt' in body)) return invalid()
    const sleptAt = timeOf(body.sleptAt)
    const wokeAt = timeOf(body.wokeAt)
    const expected = expectedOf(body.expectedUpdatedAt)
    if (sleptAt === undefined || wokeAt === undefined || expected === undefined)
      return invalid()
    if (!validTimes(sleptAt, wokeAt)) return invalid()
    return change(() => {
      const entry = records.get(id)
      if (!entry) return { changes: [], result: () => fail(404, 'Not found') }
      if (expected !== null && entry.record.updatedAt !== expected)
        return { changes: [], result: () => fail(409, 'Changed') }
      const record: StoredSleep = {
        ...entry.record,
        sleptAt,
        wokeAt,
        updatedAt: nextUpdated(entry.record.updatedAt),
      }
      return {
        changes: [{ id, expectedVersion: entry.version, record }],
        result: () => answer(200, viewOf(id, record)),
      }
    })
  }

  function remove(id: string, query: URLSearchParams) {
    const expected = expectedOf(query.get('expectedUpdatedAt') ?? undefined)
    if (expected === undefined) return invalid()
    return change(() => {
      const entry = records.get(id)
      if (!entry) return { changes: [], result: () => fail(404, 'Not found') }
      if (expected !== null && entry.record.updatedAt !== expected)
        return { changes: [], result: () => fail(409, 'Changed') }
      return {
        changes: [{ id, expectedVersion: entry.version }],
        result: () => answer(204),
      }
    })
  }

  /**
   * Answers one request of the sleep records API (`path` below
   * `/api/v1/sleep`, query included), as apps/api/src/sleep.ts would.
   */
  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<SleepResponse> {
    await refresh()
    const url = new URL(path || '/', 'https://sleep.invalid')
    const route = url.pathname.replace(/\/+$/, '')
    const input = (body ?? {}) as Record<string, unknown>
    if (typeof input !== 'object' || Array.isArray(input)) return invalid()
    if (route === '' && method === 'GET') return list(url.searchParams)
    if (route === '' && method === 'POST') return create(input)
    if (route === '/wake' && method === 'POST') return wake(input)
    if (route === '/merge' && method === 'POST') return merge(input)
    const match = /^\/([^/]+)$/.exec(route)
    if (match) {
      const id = decodeURIComponent(match[1])
      if (method === 'GET') return get(id)
      if (method === 'PATCH') return patch(id, input)
      if (method === 'DELETE') return remove(id, url.searchParams)
    }
    return fail(404, 'Not found')
  }

  /** Every record, for the move's check (no API shape). */
  async function everything() {
    await refresh()
    return new Map([...records].map(([id, e]) => [id, e.record]))
  }

  /** Reads the records again on the next request. */
  function forget() {
    loaded = undefined
  }

  return {
    request,
    all: everything,
    forget,
    isDeleted: (id: string) => deleted.has(id),
  }
}

export type SealedSleep = ReturnType<typeof createSealedSleep>
