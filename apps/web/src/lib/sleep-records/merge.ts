import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { nextUpdated } from '../sealed-records/record-times'
import { writeSleep } from './sleep-entries'
import type { SleepEntries } from './sleep-entries'
import { changed, notFound, notOneNight } from './sleep-refusals'
import { day } from './sleep-times'
import type { SleepView, StoredSleep } from './sleep-types'
import { sleepViewOf } from './sleep-view'

/** Puts a waking time recorded alone into the night before it. */
export async function mergeWake(
  entries: SleepEntries,
  nightId: string,
  wakeId: string,
  now: () => number,
): Promise<SleepView> {
  if (!nightId || !wakeId) throw new RecordRefused(notFound())
  let seen: { night: number; wake: number } | undefined
  await entries.refresh()
  return entries.change(() => {
    const night = entries.get(nightId)
    const awake = entries.get(wakeId)
    if (!night || !awake || nightId === wakeId) return refusedPlan(notFound())
    // A retry after a conflict: only the records as first read.
    if (
      seen &&
      (seen.night !== night.value.updatedAt ||
        seen.wake !== awake.value.updatedAt)
    )
      return refusedPlan(changed())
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
      return refusedPlan(notOneNight())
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
    if (crowded) return refusedPlan(changed())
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
      result: () => sleepViewOf(nightId, record),
    }
  })
}
