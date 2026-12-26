import { dayNumber, dayPart, isDay, isTime } from './calendar-days'
import { eventLimits, repeats } from './calendar-types'
import type { EventFields, Repeat } from './calendar-types'

const textOf = (value: unknown, max: number) =>
  typeof value === 'string' && value.length <= max ? value : undefined

/**
 * The fields of an event, checked: undefined when they cannot be kept (a
 * title missing or too long, times that are not times, an end before the
 * start, an end of repeating before the start).
 */
export function eventFieldsOf(input: unknown): EventFields | undefined {
  if (!input || typeof input !== 'object') return undefined
  const value = input as Record<string, unknown>
  const title = textOf(value.title, eventLimits.title)?.trim()
  const location = textOf(value.location ?? '', eventLimits.location)
  const memo = textOf(value.memo ?? '', eventLimits.memo)
  const repeat = repeats.includes(value.repeat as Repeat)
    ? (value.repeat as Repeat)
    : undefined
  const until = value.until ?? null
  if (
    !title ||
    location === undefined ||
    memo === undefined ||
    !repeat ||
    typeof value.allDay !== 'boolean'
  )
    return undefined
  const { allDay, start, end } = value
  const fits = allDay ? isDay : isTime
  if (!fits(start) || !fits(end) || end < start) return undefined
  if (until !== null && (!isDay(until) || until < dayPart(start)))
    return undefined
  return {
    title,
    allDay,
    start,
    end,
    location: location.trim(),
    memo,
    repeat,
    // Only a repeating event ends repeating.
    until: repeat === 'none' ? null : until,
  }
}

/** Whole days an event spans after the one it starts on. */
export const extraDays = (fields: Pick<EventFields, 'start' | 'end'>) =>
  (dayNumber(dayPart(fields.end)) ?? 0) -
  (dayNumber(dayPart(fields.start)) ?? 0)
