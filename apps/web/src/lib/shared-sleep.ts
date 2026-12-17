// The sleep records followers are shown (docs/e2ee-design.md 4.9), when the
// owner makes them public: an encrypted item of its own in the followers
// audience, beside the shelf. Only the times (and whether each was a nap)
// are in it: no record IDs; and the marks of the night's events (an
// emergency unlock, the records cut off), not the events.

import { parseMarks, SHARED_MARKS } from './night-events/night-marks'
import type { NightMark } from './night-events/night-marks'

/** At most this many sleeps, the newest: about three months. */
export const SHARED_SLEEPS = 100

export interface SharedSleepRecord {
  sleptAt: string | null
  wokeAt: string | null
  /** Sent only for a nap. */
  nap?: boolean
}

export interface SharedSleep {
  /** The hour the owner's day begins at, for counting sleeps by day. */
  dayStartHour: number
  /** The newest first. */
  records: SharedSleepRecord[]
  /** The marks of the night's events, the newest first. */
  marks: NightMark[]
}

/** The item's text, made from the owner's records (any order). */
export function sleepShareOf(
  records: SharedSleepRecord[],
  dayStartHour: number,
  marks: NightMark[] = [],
): string {
  const at = (r: SharedSleepRecord) => Date.parse((r.sleptAt ?? r.wokeAt)!)
  const shared = records
    .filter((r) => r.sleptAt || r.wokeAt)
    .map((r) => ({
      sleptAt: r.sleptAt,
      wokeAt: r.wokeAt,
      ...(r.nap ? { nap: true } : {}),
    }))
    .sort((a, b) => at(b) - at(a))
    .slice(0, SHARED_SLEEPS)
  // Marks only as far back as the sleeps shared (a day before the oldest).
  const oldest = shared.at(-1)
  const since = oldest ? at(oldest) - 86_400_000 : Infinity
  const marked = marks
    .filter((m) => Date.parse(m.at) >= since)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, SHARED_MARKS)
  return JSON.stringify({
    sleep: 1,
    dayStartHour,
    records: shared,
    ...(marked.length ? { marks: marked } : {}),
  })
}

const time = (value: unknown) =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null

/** The shared records, or undefined when the text is not a sleep share. */
export function parseSleepShare(json: string): SharedSleep | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return undefined
  }
  const value = parsed as Partial<{
    sleep: unknown
    dayStartHour: unknown
    records: unknown
    marks: unknown
  }>
  if (value.sleep !== 1 || !Array.isArray(value.records)) return undefined
  const hour = Number(value.dayStartHour)
  return {
    dayStartHour: Number.isInteger(hour) && hour >= 0 && hour < 24 ? hour : 5,
    records: value.records
      .slice(0, SHARED_SLEEPS)
      .map((r: Partial<SharedSleepRecord> | null) => ({
        sleptAt: time(r?.sleptAt),
        wokeAt: time(r?.wokeAt),
        ...(r?.nap === true ? { nap: true } : {}),
      }))
      .filter((r) => r.sleptAt || r.wokeAt),
    marks: parseMarks(value.marks),
  }
}
