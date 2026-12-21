import { RecordRefused } from '../sealed-records/record-refused'
import { nextUpdated } from '../sealed-records/record-times'
import { writeSleep } from './sleep-entries'
import type { SleepEntries } from './sleep-entries'
import { invalidTimes } from './sleep-refusals'
import { day, latestOf, timeOf } from './sleep-times'
import type { SealedPlan } from '../sealed-records/sealed-entries'
import type { SLEEP_KIND, SleepView, StoredSleep } from './sleep-types'
import { sleepViewOf } from './sleep-view'

/**
 * おはよう: ends the latest night of the past day still without a waking
 * time, unless something was recorded after it; otherwise records the
 * waking time alone. Says which it did, so it can be taken back.
 */
export async function recordWake(
  entries: SleepEntries,
  time: unknown,
  now: () => number,
  newId: () => string,
): Promise<{ kind: 'completed' | 'created'; record: SleepView }> {
  const wokeAt = timeOf(time)
  if (!wokeAt) throw new RecordRefused(invalidTimes())
  const wokeMs = Date.parse(wokeAt)
  const id = newId()
  await entries.refresh()
  return entries.change(
    (): SealedPlan<
      StoredSleep,
      typeof SLEEP_KIND,
      { kind: 'completed' | 'created'; record: SleepView }
    > => {
      const current = entries.live()
      const night = current
        .filter(([sid, { value: s }]) => {
          if (s.wokeAt !== null || s.sleptAt === null) return false
          const slept = Date.parse(s.sleptAt)
          if (!(slept < wokeMs && slept > wokeMs - day)) return false
          // Nothing recorded after the night began, at any time.
          return !current.some(
            ([rid, { value: r }]) =>
              rid !== sid && Date.parse(latestOf(r)) > slept,
          )
        })
        .sort(
          ([, a], [, b]) =>
            Date.parse(b.value.sleptAt!) - Date.parse(a.value.sleptAt!),
        )
        .at(0)
      if (night) {
        const [nightId, entry] = night
        const record: StoredSleep = {
          ...entry.value,
          wokeAt,
          updatedAt: nextUpdated(now(), entry.value.updatedAt),
        }
        return {
          changes: [writeSleep(nightId, entry.version, record)],
          result: () => ({
            kind: 'completed',
            record: sleepViewOf(nightId, record),
          }),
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
        changes: [writeSleep(id, 0n, record)],
        result: () => ({
          kind: 'created',
          record: sleepViewOf(id, record),
        }),
      }
    },
  )
}
