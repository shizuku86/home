// The sleep records in encrypted storage (docs/e2ee-design.md stage 6).
// Each record is one item of an audience only its owner reads, kept apart
// from the library's so a sleep press never conflicts with a book edit
// and never reads the books. Requests keep the shape of the sleep records
// API the pages were written against (docs/sleep.md); they are answered
// here.

import { SealedEntries } from './sealed-records/sealed-entries'
import type { SealedChange, SealedPlan } from './sealed-records/sealed-entries'
import {
  answer,
  fail,
  invalid,
  notFound,
} from './sealed-records/record-response'
import type { RecordResponse } from './sealed-records/record-response'
import type { SealedStore } from './sealed-records/sealed-store'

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
export type SleepStore = SealedStore<typeof SLEEP_KIND>

export type SleepResponse = RecordResponse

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

type Plan = SealedPlan<StoredSleep, typeof SLEEP_KIND, SleepResponse>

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
  const records = new SealedEntries(deps.store, deps.audienceId, {
    kinds: [SLEEP_KIND],
    parse: (json) => parseStored(json),
    tampered: () =>
      new SleepTampered(
        'the stored sleep records do not match their signed index',
      ),
  })
  const change = (plan: () => Plan) => records.change(plan)
  /** The records, each with its version, as the requests read them. */
  const all = () =>
    records
      .live()
      .map(([id, e]) => [id, { version: e.version, record: e.value }] as const)
  const entryOf = (id: string) => {
    const entry = records.get(id)
    return entry && { version: entry.version, record: entry.value }
  }
  /** A record written over the version read (deleted without `record`). */
  const write = (
    id: string,
    expectedVersion: bigint,
    record?: StoredSleep,
  ): SealedChange<StoredSleep, typeof SLEEP_KIND> => ({
    id,
    kind: SLEEP_KIND,
    expectedVersion,
    value: record,
  })

  /** Newest first, as the API lists them. */
  function sorted() {
    return all().sort(([aId, a], [bId, b]) => {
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
        changes: [write(id, 0n, record)],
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
      const current = all()
      const night = current
        .filter(([sid, { record: s }]) => {
          if (s.wokeAt !== null || s.sleptAt === null) return false
          const slept = Date.parse(s.sleptAt)
          if (!(slept < wokeMs && slept > wokeMs - day)) return false
          // Nothing recorded after the night began, at any time.
          return !current.some(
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
          changes: [write(nightId, entry.version, record)],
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
        changes: [write(id, 0n, record)],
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
      const night = entryOf(nightId)
      const awake = entryOf(wakeId)
      if (!night || !awake || nightId === wakeId)
        return { changes: [], result: () => notFound() }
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
      const crowded = all().some(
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
          write(nightId, night.version, record),
          write(wakeId, awake.version),
        ],
        result: () => answer(200, viewOf(nightId, record)),
      }
    })
  }

  function get(id: string) {
    const entry = entryOf(id)
    return entry ? answer(200, viewOf(id, entry.record)) : notFound()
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
      const entry = entryOf(id)
      if (!entry) return { changes: [], result: () => notFound() }
      if (expected !== null && entry.record.updatedAt !== expected)
        return { changes: [], result: () => fail(409, 'Changed') }
      const record: StoredSleep = {
        ...entry.record,
        sleptAt,
        wokeAt,
        updatedAt: nextUpdated(entry.record.updatedAt),
      }
      return {
        changes: [write(id, entry.version, record)],
        result: () => answer(200, viewOf(id, record)),
      }
    })
  }

  function remove(id: string, query: URLSearchParams) {
    const expected = expectedOf(query.get('expectedUpdatedAt') ?? undefined)
    if (expected === undefined) return invalid()
    return change(() => {
      const entry = entryOf(id)
      if (!entry) return { changes: [], result: () => notFound() }
      if (expected !== null && entry.record.updatedAt !== expected)
        return { changes: [], result: () => fail(409, 'Changed') }
      return {
        changes: [write(id, entry.version)],
        result: () => answer(204),
      }
    })
  }

  /**
   * Answers one request of the sleep records API (`path` below
   * `/api/v1/sleep`, query included), as docs/sleep.md describes.
   */
  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<SleepResponse> {
    await records.refresh()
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
    return notFound()
  }

  return { request }
}

export type SealedSleep = ReturnType<typeof createSealedSleep>
