import type { NightMark } from '#/lib/night-events/night-marks'
import { dateValue } from '#/lib/sleep/moment-input'
import { sleepDayStart } from '#/lib/sleep/sleep-day'
import type { Night } from '#/lib/sleep/nights'

/** One sleep day of the period, with the sleep that counts on it. */
export interface Column {
  day: string
  /** The night's sleep, naps left out. */
  hours: number | null
  nights: Night[]
  /** The naps that ended on the day, and how long they were in all. */
  naps: Night[]
  napHours: number | null
  /** The marks of the night's events on the day. */
  marks: NightMark[]
}

/**
 * The sleep days of the period, the oldest first, with each one's sleep,
 * its naps apart, and the marks of its night's events.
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
    const own = nights.filter((night) => night.day === day && !night.nap)
    const naps = nights.filter((night) => night.day === day && night.nap)
    columns.push({
      day,
      nights: own,
      naps,
      napHours: naps.length ? naps.reduce((sum, n) => sum + n.hours, 0) : null,
      marks: marks.filter((mark) => dayOf(mark.at) === day),
      hours: own.length ? own.reduce((sum, n) => sum + n.hours, 0) : null,
    })
  }
  return columns
}
