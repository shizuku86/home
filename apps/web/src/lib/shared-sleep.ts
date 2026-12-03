// The sleep records followers are shown (docs/e2ee-design.md 4.9), when the
// owner makes them public: an encrypted item of its own in the followers
// audience, beside the shelf. Only the times are in it: no record IDs.

/** At most this many sleeps, the newest: about three months. */
export const SHARED_SLEEPS = 100

export interface SharedSleepRecord {
  sleptAt: string | null
  wokeAt: string | null
}

export interface SharedSleep {
  /** The hour the owner's day begins at, for counting sleeps by day. */
  dayStartHour: number
  /** The newest first. */
  records: SharedSleepRecord[]
}

/** The item's text, made from the owner's records (any order). */
export function sleepShareOf(
  records: SharedSleepRecord[],
  dayStartHour: number,
): string {
  const at = (r: SharedSleepRecord) => Date.parse((r.sleptAt ?? r.wokeAt)!)
  return JSON.stringify({
    sleep: 1,
    dayStartHour,
    records: records
      .filter((r) => r.sleptAt || r.wokeAt)
      .map((r) => ({ sleptAt: r.sleptAt, wokeAt: r.wokeAt }))
      .sort((a, b) => at(b) - at(a))
      .slice(0, SHARED_SLEEPS),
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
      }))
      .filter((r) => r.sleptAt || r.wokeAt),
  }
}
