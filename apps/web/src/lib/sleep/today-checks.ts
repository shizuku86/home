import { recordedSince, sleepDayStart } from './sleep-day'
import type { SleepRecord } from './sleep-types'
import type { SleepToday } from './sleep-today'

/** Whether anything is recorded for the sleep day holding `now`. */
export function recordedToday(state: SleepToday, now = new Date()) {
  return recordedSince(
    state.recent,
    sleepDayStart(now, state.settings.dayStartHour),
  )
}

/**
 * The night that keeps everything else closed until おはよう: the latest
 * record is a night with no waking time, however long ago it began. A
 * おはよう too long after it is recorded on its own and opens the app.
 */
export function lockedNight(state: SleepToday | undefined, now = new Date()) {
  if (!state?.settings.bedtimeLock) return undefined
  const latest = state.recent[0] as SleepRecord | undefined
  return latest?.sleptAt &&
    !latest.wokeAt &&
    Date.parse(latest.sleptAt) <= now.getTime()
    ? latest
    : undefined
}

/** Whether to ask for today's record now. */
export function needsRecord(state: SleepToday | undefined, now = new Date()) {
  return !!state?.settings.prompt && !recordedToday(state, now)
}
