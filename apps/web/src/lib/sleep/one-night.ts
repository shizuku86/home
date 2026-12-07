import { sleepRequest } from './sleep-route'
import type { SleepRecord } from './sleep-types'

/** The day: the longest a night is taken to last. */
const nightLimit = 24 * 3_600_000

/**
 * Whether `wake` (a waking time recorded alone) belongs to `night` (a
 * night without one) recorded just before it.
 */
export function oneNight(night: SleepRecord | undefined, wake: SleepRecord) {
  if (!night?.sleptAt || night.wokeAt || !wake.wokeAt || wake.sleptAt)
    return false
  const gap = Date.parse(wake.wokeAt) - Date.parse(night.sleptAt)
  return gap > 0 && gap < nightLimit
}

/** Puts a waking time recorded alone into the night before it. */
export async function mergeNight(night: SleepRecord, wake: SleepRecord) {
  return sleepRequest<SleepRecord>('/merge', {
    method: 'POST',
    body: JSON.stringify({ nightId: night.id, wakeId: wake.id }),
  })
}
