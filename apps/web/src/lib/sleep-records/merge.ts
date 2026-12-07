import {
  answer,
  fail,
  invalid,
  notFound,
} from '../sealed-records/record-response'
import { nextUpdated } from '../sealed-records/record-times'
import { writeSleep } from './sleep-entries'
import type { SleepEntries, SleepPlan } from './sleep-entries'
import { day } from './sleep-times'
import type { StoredSleep } from './sleep-types'
import { sleepViewOf } from './sleep-view'

/** Puts a waking time recorded alone into the night before it. */
export function mergeWake(
  entries: SleepEntries,
  body: Record<string, unknown>,
  now: () => number,
) {
  const { nightId, wakeId } = body
  if (
    typeof nightId !== 'string' ||
    typeof wakeId !== 'string' ||
    !nightId ||
    !wakeId
  )
    return invalid()
  let seen: { night: number; wake: number } | undefined
  return entries.change((): SleepPlan => {
    const night = entries.get(nightId)
    const awake = entries.get(wakeId)
    if (!night || !awake || nightId === wakeId)
      return { changes: [], result: () => notFound() }
    // A retry after a conflict: only the records as first read.
    if (
      seen &&
      (seen.night !== night.value.updatedAt ||
        seen.wake !== awake.value.updatedAt)
    )
      return { changes: [], result: () => fail(409, 'Changed') }
    seen = { night: night.value.updatedAt, wake: awake.value.updatedAt }
    const n = night.value,
      w = awake.value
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
    const crowded = entries
      .live()
      .some(
        ([id, { value: r }]) =>
          id !== nightId &&
          id !== wakeId &&
          (between(r.sleptAt) || between(r.wokeAt)),
      )
    if (crowded) return { changes: [], result: () => fail(409, 'Changed') }
    const record: StoredSleep = {
      ...n,
      wokeAt: w.wokeAt,
      updatedAt: nextUpdated(now(), n.updatedAt),
    }
    return {
      changes: [
        writeSleep(nightId, night.version, record),
        writeSleep(wakeId, awake.version),
      ],
      result: () => answer(200, sleepViewOf(nightId, record)),
    }
  })
}
