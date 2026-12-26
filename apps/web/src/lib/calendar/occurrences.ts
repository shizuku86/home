import { dayNumber, dayOf, dayPart } from './calendar-days'
import type { CalendarEvent } from './calendar-types'
import { extraDays } from './event-fields'

/** One time an event takes place: its first, or one of its repeats. */
export interface Occurrence {
  event: CalendarEvent
  /** A day (all day) or a wall-clock time, as the event's. */
  start: string
  end: string
  /** For a list: the event and the day it starts. */
  key: string
}

const isLeap = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

function daysIn(year: number, month: number) {
  return [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][
    month
  ]
}

/**
 * The days a repeating event starts on, from its first, up to `last`.
 * Monthly on the 31st skips the months without one, and yearly on 29
 * February the years without one (as other calendars do).
 */
function* startDays(event: CalendarEvent, from: number, last: number) {
  const first = dayNumber(dayPart(event.start)) ?? 0
  const until = event.until === null ? last : (dayNumber(event.until) ?? last)
  const end = Math.min(last, until)
  if (event.repeat === 'none') {
    if (first <= end) yield first
    return
  }
  if (event.repeat === 'daily' || event.repeat === 'weekly') {
    const step = event.repeat === 'daily' ? 1 : 7
    // Straight to the first that may reach `from`.
    const skip = Math.max(0, Math.floor((from - first) / step))
    for (let day = first + skip * step; day <= end; day += step) yield day
    return
  }
  const [y, m, d] = dayPart(event.start).split('-').map(Number)
  // Straight to the month (or year) of `from`, if it is after the first.
  const since = new Date(Math.max(from, first) * 86_400_000)
  const monthsAfter =
    (since.getUTCFullYear() - y) * 12 + since.getUTCMonth() - (m - 1)
  const step = event.repeat === 'monthly' ? 1 : 12
  for (let i = Math.floor(monthsAfter / step); ; i++) {
    const months = i * step
    const year = y + Math.floor((m - 1 + months) / 12)
    const month = (m - 1 + months) % 12
    const at = Date.UTC(year, month, 1) / 86_400_000
    if (at > end) return
    if (d <= daysIn(year, month)) {
      const day = at + d - 1
      if (day <= end) yield day
    }
  }
}

/**
 * The times events take place that touch the days `from`…`to` (days,
 * both included), in the order they start; an all-day one before the
 * timed ones of its day.
 */
export function occurrencesIn(
  events: CalendarEvent[],
  from: string,
  to: string,
): Occurrence[] {
  const first = dayNumber(from) ?? 0
  const last = dayNumber(to) ?? 0
  const found: Occurrence[] = []
  for (const event of events) {
    const span = extraDays(event)
    const time = event.allDay ? '' : event.start.slice(10)
    const endTime = event.allDay ? '' : event.end.slice(10)
    for (const day of startDays(event, first - span, last)) {
      if (day + span < first) continue
      found.push({
        event,
        start: dayOf(day) + time,
        end: dayOf(day + span) + endTime,
        key: `${event.id}:${dayOf(day)}`,
      })
    }
  }
  return found.sort(
    (a, b) =>
      dayPart(a.start).localeCompare(dayPart(b.start)) ||
      Number(b.event.allDay) - Number(a.event.allDay) ||
      a.start.localeCompare(b.start) ||
      a.event.title.localeCompare(b.event.title),
  )
}

/** Whether an occurrence is on the day (it starts, ends or goes over it). */
export const isOn = (occurrence: Occurrence, day: string) =>
  dayPart(occurrence.start) <= day && day <= dayPart(occurrence.end)
