import type { SleepRecord } from './sleep-types'

/** The newest sleep record, as the Windows app takes it (`sleep_changed`). */
export interface AppSleepState {
  user: string
  record: { id: string; sleptAt: number | null; wokeAt: number | null } | null
}

const msOf = (value: string | null) => {
  if (value === null) return null
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? null : ms
}

/** `newest` is the first of the records listed newest first. */
export function appSleepState(
  user: string,
  newest: SleepRecord | undefined,
): AppSleepState {
  return {
    user,
    record: newest
      ? {
          id: newest.id,
          sleptAt: msOf(newest.sleptAt),
          wokeAt: msOf(newest.wokeAt),
        }
      : null,
  }
}
