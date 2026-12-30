import { recordedSince, sleepDayStart } from './sleep-day'
import type { SleepToday } from './sleep-today'

/** Whether anything is recorded for the sleep day holding `now`. */
export function recordedToday(state: SleepToday, now = new Date()) {
  return recordedSince(
    state.recent,
    sleepDayStart(now, state.settings.dayStartHour),
  )
}

/**
 * The night going on: the latest record is a night with no waking time,
 * however long ago it began. A おはよう too long after it is recorded on
 * its own and ends it all the same.
 */
export function openNight(state: SleepToday | undefined, now = new Date()) {
  const latest = state?.recent[0]
  return latest?.sleptAt &&
    !latest.wokeAt &&
    Date.parse(latest.sleptAt) <= now.getTime()
    ? latest
    : undefined
}

/** An おはよう this long after an おやすみ still ends that night. */
const NIGHT_LASTS = 24 * 3_600_000

/**
 * The night whose screen covers until おはよう (routine-cover.tsx). One begun
 * longer ago than おはよう can end, forgotten or typed in for a day long
 * past, does not.
 */
export function coveringNight(state: SleepToday | undefined, now = new Date()) {
  const night = openNight(state, now)
  return night?.sleptAt &&
    now.getTime() - Date.parse(night.sleptAt) < NIGHT_LASTS
    ? { id: night.id, sleptAt: night.sleptAt }
    : undefined
}

/**
 * The night that keeps the Windows app's own pages closed until おはよう, if
 * the user has it so (elsewhere the night's screen covers, routine-cover.tsx).
 */
export const lockedNight = (state: SleepToday | undefined, now = new Date()) =>
  state?.settings.bedtimeLock ? openNight(state, now) : undefined

/** Whether to ask for today's record now. */
export function needsRecord(state: SleepToday | undefined, now = new Date()) {
  return !!state?.settings.prompt && !recordedToday(state, now)
}
