import type { NightMark } from '#/lib/night-events/night-marks'
import { dateValue } from '#/lib/sleep/moment-input'
import { sleepDayStart } from '#/lib/sleep/sleep-day'
import type { Night } from '#/lib/sleep/nights'

/** One sleep day of the period, with the sleep that counts on it. */
export interface Column {
  day: string
  hours: number | null
  nights: Night[]
  /** The marks of the night's events on the day. */
  marks: NightMark[]
}

/**
 * The sleep days of the period, the oldest first, with each one's sleep
 * and the marks of its night's events.
 */
export function columnsOf(
  nights: Night[],
  days: number,
  dayStartHour: number,
  marks: NightMark[] = [],
) {
  const dayOf = (at: string) =>
    dateValue(sleepDayStart(new Date(at), dayStartHour))
  const today = sleepDayStart(new Date(), dayStartHour)
  const columns: Column[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(today)
    date.setDate(date.getDate() - i)
    const day = dateValue(date)
    const own = nights.filter((night) => night.day === day)
    columns.push({
      day,
      nights: own,
      marks: marks.filter((mark) => dayOf(mark.at) === day),
      hours: own.length ? own.reduce((sum, n) => sum + n.hours, 0) : null,
    })
  }
  return columns
}
