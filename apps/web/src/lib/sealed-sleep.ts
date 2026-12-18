// The sleep records in encrypted storage (docs/e2ee-design.md stage 6).
// Each record is one item of an audience only its owner reads, kept apart
// from the library's so a sleep press never conflicts with a book edit
// and never reads the books. Requests keep the shape of the sleep records
// API the pages were written against (docs/sleep.md); they are answered
// here.

import { recordPage } from './sealed-records/record-page'
import { readRecordRequest, recordIdOf } from './sealed-records/record-request'
import {
  answer,
  fail,
  invalid,
  notFound,
} from './sealed-records/record-response'
import { nextUpdated } from './sealed-records/record-times'
import { mergeWake } from './sleep-records/merge'
import { napOf, withNap } from './sleep-records/nap'
import { SleepEntries, writeSleep } from './sleep-records/sleep-entries'
import type { SleepPlan } from './sleep-records/sleep-entries'
import { expectedOf, timeOf, validTimes } from './sleep-records/sleep-times'
import type { SleepResponse, SleepStore } from './sleep-records/sleep-types'
import { sleepViewOf } from './sleep-records/sleep-view'
import { recordWake } from './sleep-records/wake'

export interface SealedSleepDeps {
  store: SleepStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

export function createSealedSleep(deps: SealedSleepDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new SleepEntries(deps.store, deps.audienceId)
  const change = (plan: () => SleepPlan) => entries.change(plan)

  function list(query: URLSearchParams) {
    const page = recordPage(query)
    if (!page) return invalid()
    return answer(
      200,
      entries
        .sorted()
        .slice(page.offset, page.offset + page.limit)
        .map(([id, e]) => sleepViewOf(id, e.value)),
    )
  }

  function create(body: Record<string, unknown>) {
    const sleptAt = body.sleptAt === undefined ? null : timeOf(body.sleptAt)
    const wokeAt = body.wokeAt === undefined ? null : timeOf(body.wokeAt)
    const nap = body.nap === undefined ? false : napOf(body.nap)
    if (sleptAt === undefined || wokeAt === undefined || nap === undefined)
      return invalid()
    if (!validTimes(sleptAt, wokeAt)) return invalid()
    const id = newId()
    return change(() => {
      const at = now()
      const record = withNap(
        { schema: 1, sleptAt, wokeAt, createdAt: at, updatedAt: at },
        nap,
      )
      return {
        changes: [writeSleep(id, 0n, record)],
        result: () => answer(201, sleepViewOf(id, record)),
      }
    })
  }

  function get(id: string) {
    const entry = entries.get(id)
    return entry ? answer(200, sleepViewOf(id, entry.value)) : notFound()
  }

  function patch(id: string, body: Record<string, unknown>) {
    if (!('sleptAt' in body) || !('wokeAt' in body)) return invalid()
    const sleptAt = timeOf(body.sleptAt)
    const wokeAt = timeOf(body.wokeAt)
    const expected = expectedOf(body.expectedUpdatedAt)
    // Left out, the record stays a nap or not as it was.
    const nap = body.nap === undefined ? null : napOf(body.nap)
    if (
      sleptAt === undefined ||
      wokeAt === undefined ||
      expected === undefined ||
      nap === undefined
    )
      return invalid()
    if (!validTimes(sleptAt, wokeAt)) return invalid()
    return change(() => {
      const entry = entries.get(id)
      if (!entry) return { changes: [], result: () => notFound() }
      if (expected !== null && entry.value.updatedAt !== expected)
        return { changes: [], result: () => fail(409, 'Changed') }
      const record = withNap(
        {
          ...entry.value,
          sleptAt,
          wokeAt,
          updatedAt: nextUpdated(now(), entry.value.updatedAt),
        },
        nap ?? entry.value.nap === true,
      )
      return {
        changes: [writeSleep(id, entry.version, record)],
        result: () => answer(200, sleepViewOf(id, record)),
      }
    })
  }

  function remove(id: string, query: URLSearchParams) {
    const expected = expectedOf(query.get('expectedUpdatedAt') ?? undefined)
    if (expected === undefined) return invalid()
    return change(() => {
      const entry = entries.get(id)
      if (!entry) return { changes: [], result: () => notFound() }
      if (expected !== null && entry.value.updatedAt !== expected)
        return { changes: [], result: () => fail(409, 'Changed') }
      return {
        changes: [writeSleep(id, entry.version)],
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
    await entries.refresh()
    const { route, query, input } = readRecordRequest(method, path, body)
    if (!input) return invalid()
    if (route === '' && method === 'GET') return list(query)
    if (route === '' && method === 'POST') return create(input)
    if (route === '/wake' && method === 'POST')
      return recordWake(entries, input, now, newId)
    if (route === '/merge' && method === 'POST')
      return mergeWake(entries, input, now)
    const id = recordIdOf(route)
    if (id !== undefined) {
      if (method === 'GET') return get(id)
      if (method === 'PATCH') return patch(id, input)
      if (method === 'DELETE') return remove(id, query)
    }
    return notFound()
  }

  return { request }
}

export type SealedSleep = ReturnType<typeof createSealedSleep>
