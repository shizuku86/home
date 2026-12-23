/** Days as `2026-12-23`, counted without hours or time zones. */
export type DateUnit = 'day' | 'week' | 'month' | 'year'
export const dateUnits = ['day', 'week', 'month', 'year'] as const

const oneDay = 24 * 3600_000

/** The start of the day in UTC; undefined for what is no day (yet). */
export function dayOf(text: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return undefined
  const day = new Date(`${text}T00:00:00Z`)
  // 02-31 is read as March: no such day.
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text)
    ? day
    : undefined
}

/** From one day to another: 1 for the next day, below zero for one before. */
export const daysBetween = (from: Date, to: Date) =>
  Math.round((to.getTime() - from.getTime()) / oneDay)

/**
 * The day so many units on (back, below zero). A month or a year on from
 * a day the month has not (01-31, 02-29) is the month's last day.
 * Undefined beyond the years 1 to 9999.
 */
export function moveDay(from: Date, amount: number, unit: DateUnit) {
  const day = new Date(from)
  if (unit === 'day' || unit === 'week')
    day.setUTCDate(day.getUTCDate() + amount * (unit === 'week' ? 7 : 1))
  else {
    const date = day.getUTCDate()
    day.setUTCDate(1)
    day.setUTCMonth(day.getUTCMonth() + amount * (unit === 'year' ? 12 : 1))
    const last = new Date(day)
    last.setUTCMonth(last.getUTCMonth() + 1, 0)
    day.setUTCDate(Math.min(date, last.getUTCDate()))
  }
  const year = day.getUTCFullYear()
  return year >= 1 && year <= 9999 ? day : undefined
}
