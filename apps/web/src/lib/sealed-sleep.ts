// The sleep records in encrypted storage (docs/e2ee-design.md stage 6).
// Each record is one item of an audience only its owner reads, kept apart
// from the library's so a sleep press never conflicts with a book edit
// and never reads the books. The rules are those of docs/sleep.md.

import { pageOf } from './sealed-records/list-page'
import type { ListPage } from './sealed-records/list-page'
import { RecordRefused, refusedPlan } from './sealed-records/record-refused'
import { nextUpdated } from './sealed-records/record-times'
import { mergeWake } from './sleep-records/merge'
import { napOf, withNap } from './sleep-records/nap'
import { SleepEntries, writeSleep } from './sleep-records/sleep-entries'
import { changed, invalidTimes, notFound } from './sleep-records/sleep-refusals'
import { expectedOf, timeOf, validTimes } from './sleep-records/sleep-times'
import type { SleepStore, SleepView } from './sleep-records/sleep-types'
import { sleepViewOf } from './sleep-records/sleep-view'
import { recordWake } from './sleep-records/wake'

export interface SealedSleepDeps {
  store: SleepStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

/** A record's times; either may be left out (null), but not both. */
export interface SleepTimesInput {
  sleptAt?: unknown
  wokeAt?: unknown
  /** A nap, not the night's sleep. */
  nap?: unknown
}

/** The two times, checked; refused when not valid. */
function timesOf(sleptAt: unknown, wokeAt: unknown) {
  const slept = timeOf(sleptAt)
  const woke = timeOf(wokeAt)
  if (slept === undefined || woke === undefined || !validTimes(slept, woke))
    throw new RecordRefused(invalidTimes())
  return { sleptAt: slept, wokeAt: woke }
}

/** `expectedUpdatedAt`, checked; refused when it is not a time. */
function expectedTime(value: unknown) {
  const expected = expectedOf(value)
  if (expected === undefined) throw new RecordRefused(invalidTimes())
  return expected
}

export function createSealedSleep(deps: SealedSleepDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new SleepEntries(deps.store, deps.audienceId)

  /** A page of the records: the latest first. */
  async function list(page: ListPage): Promise<SleepView[]> {
    await entries.refresh()
    return pageOf(entries.sorted(), page).map(([id, e]) =>
      sleepViewOf(id, e.value),
    )
  }

  /** Records a night (or a nap); a time left out is not known. */
  async function create(input: SleepTimesInput): Promise<SleepView> {
    const times = timesOf(input.sleptAt ?? null, input.wokeAt ?? null)
    const nap = input.nap === undefined ? false : napOf(input.nap)
    if (nap === undefined) throw new RecordRefused(invalidTimes())
    const id = newId()
    await entries.refresh()
    return entries.change(() => {
      const at = now()
      const record = withNap(
        { schema: 1, ...times, createdAt: at, updatedAt: at },
        nap,
      )
      return {
        changes: [writeSleep(id, 0n, record)],
        result: () => sleepViewOf(id, record),
      }
    })
  }

  /**
   * Sets a record's times (both given; null for one not known), unless it
   * changed since `expectedUpdatedAt`. Left out, `nap` stays as it was.
   */
  async function update(
    id: string,
    input: SleepTimesInput & { expectedUpdatedAt?: unknown },
  ): Promise<SleepView> {
    if (!('sleptAt' in input) || !('wokeAt' in input))
      throw new RecordRefused(invalidTimes())
    const times = timesOf(input.sleptAt, input.wokeAt)
    const expected = expectedTime(input.expectedUpdatedAt)
    const nap = input.nap === undefined ? null : napOf(input.nap)
    if (nap === undefined) throw new RecordRefused(invalidTimes())
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(id)
      if (!entry) return refusedPlan(notFound())
      if (expected !== null && entry.value.updatedAt !== expected)
        return refusedPlan(changed())
      const record = withNap(
        {
          ...entry.value,
          ...times,
          updatedAt: nextUpdated(now(), entry.value.updatedAt),
        },
        nap ?? entry.value.nap === true,
      )
      return {
        changes: [writeSleep(id, entry.version, record)],
        result: () => sleepViewOf(id, record),
      }
    })
  }

  /** Deletes a record, unless it changed since `expectedUpdatedAt`. */
  async function remove(id: string, expectedUpdatedAt?: string) {
    const expected = expectedTime(expectedUpdatedAt)
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(id)
      if (!entry) return refusedPlan(notFound())
      if (expected !== null && entry.value.updatedAt !== expected)
        return refusedPlan(changed())
      return {
        changes: [writeSleep(id, entry.version)],
        result: () => undefined,
      }
    })
  }

  return {
    list,
    create,
    update,
    remove,
    /** おはよう at `wokeAt` (see `recordWake`). */
    wake: (wokeAt: string) => recordWake(entries, wokeAt, now, newId),
    /** Puts a waking time recorded alone into the night before it. */
    merge: (nightId: string, wakeId: string) =>
      mergeWake(entries, nightId, wakeId, now),
  }
}

export type SealedSleep = ReturnType<typeof createSealedSleep>
