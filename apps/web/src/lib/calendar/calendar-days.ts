// Days as `2026-12-26`, counted without time zones: a day is a day on the
// wall calendar, whatever the device's clock does.

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/
const timePattern = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/

/** The day as a number of days since 1970-01-01 (undefined: no day). */
export function dayNumber(day: string): number | undefined {
  const match = dayPattern.exec(day)
  if (!match) return undefined
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const at = Date.UTC(y, m - 1, d)
  const back = new Date(at)
  if (
    back.getUTCFullYear() !== y ||
    back.getUTCMonth() !== m - 1 ||
    back.getUTCDate() !== d
  )
    return undefined
  return at / 86_400_000
}

/** The day of a number of days since 1970-01-01. */
export function dayOf(number: number): string {
  return new Date(number * 86_400_000).toISOString().slice(0, 10)
}

export const isDay = (value: unknown): value is string =>
  typeof value === 'string' && dayNumber(value) !== undefined

/** A wall-clock time such as `2026-12-26T10:00`. */
export const isTime = (value: unknown): value is string =>
  typeof value === 'string' &&
  timePattern.test(value) &&
  isDay(value.slice(0, 10))

/** The day part of a day or a time. */
export const dayPart = (value: string) => value.slice(0, 10)

/** Minutes since midnight of a time (`10:30` → 630). */
export const minutesOf = (time: string) =>
  Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16))

/** The day the device's own clock shows now. */
export function today(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** 0 for Sunday … 6 for Saturday. */
export const weekdayOf = (day: string) => {
  const number = dayNumber(day) ?? 0
  // 1970-01-01 was a Thursday.
  return (((number + 4) % 7) + 7) % 7
}

export const addDays = (day: string, count: number) =>
  dayOf((dayNumber(day) ?? 0) + count)

/** The first day of the month `months` after the day's month. */
export function addMonths(day: string, months: number) {
  const y = Number(day.slice(0, 4))
  const m = Number(day.slice(5, 7)) - 1 + months
  const year = y + Math.floor(m / 12)
  const month = ((m % 12) + 12) % 12
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-01`
}
