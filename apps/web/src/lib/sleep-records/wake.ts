import { answer, invalid } from '../sealed-records/record-response'
import { nextUpdated } from '../sealed-records/record-times'
import { writeSleep } from './sleep-entries'
import type { SleepEntries, SleepPlan } from './sleep-entries'
import { day, latestOf, timeOf } from './sleep-times'
import type { StoredSleep } from './sleep-types'
import { sleepViewOf } from './sleep-view'

/**
 * おはよう: ends the latest night of the past day still without a waking
 * time, unless something was recorded after it; otherwise records the
 * waking time alone (as the API's POST /wake).
 */
export function recordWake(
  entries: SleepEntries,
  body: Record<string, unknown>,
  now: () => number,
  newId: () => string,
) {
  const wokeAt = timeOf(body.wokeAt)
  if (!wokeAt) return invalid()
  const wokeMs = Date.parse(wokeAt)
  const id = newId()
  return entries.change((): SleepPlan => {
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
        result: () =>
          answer(200, {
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
      result: () =>
        answer(201, { kind: 'created', record: sleepViewOf(id, record) }),
    }
  })
}
