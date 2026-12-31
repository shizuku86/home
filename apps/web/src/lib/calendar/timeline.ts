import { dayPart, minutesOf } from './calendar-days'
import type { LifeRecord } from './life-records'
import { isTimed, recordKinds } from './life-records'
import type { Occurrence } from './occurrences'

// How the events and what was done are laid out on a day.

/** Something on the calendar: an event, or a record of what was done. */
export type CalendarItem = { key: string; start: string; end: string } & (
  | { what: 'event'; occurrence: Occurrence }
  | { what: 'record'; record: LifeRecord }
)

export const eventItem = (occurrence: Occurrence): CalendarItem => ({
  what: 'event',
  key: occurrence.key,
  start: occurrence.start,
  end: occurrence.end,
  occurrence,
})

export const recordItem = (record: LifeRecord): CalendarItem => ({
  what: 'record',
  key: record.key,
  start: record.start,
  end: record.end,
  record,
})

/** Minutes in a day. */
export const DAY = 1440

/**
 * Whether an item is on the day. One that ends at its midnight is not:
 * it was over as the day began (an event of no length there still is).
 */
export function itemOn(item: CalendarItem, day: string) {
  if (dayPart(item.start) > day || day > dayPart(item.end)) return false
  return !(
    isTimed(item) &&
    dayPart(item.start) < day &&
    dayPart(item.end) === day &&
    minutesOf(item.end) === 0
  )
}

const orderOf = (item: CalendarItem) =>
  item.what === 'event' ? -1 : recordKinds.indexOf(item.record.kind)

/** The items of a day: those of the whole day first, then by time. */
export const itemsOn = (items: CalendarItem[], day: string) =>
  items
    .filter((item) => itemOn(item, day))
    .sort(
      (a, b) =>
        Number(isTimed(a)) - Number(isTimed(b)) ||
        (isTimed(a) ? a.start.localeCompare(b.start) : 0) ||
        orderOf(a) - orderOf(b) ||
        a.key.localeCompare(b.key),
    )

/** The part of a timed item on one day, in minutes from its midnight. */
export interface Segment {
  item: CalendarItem
  from: number
  to: number
}

/** The timed items' parts on a day, in the order they start. */
export const segmentsOn = (items: CalendarItem[], day: string): Segment[] =>
  items
    .filter((item) => isTimed(item) && itemOn(item, day))
    .map((item) => {
      const from = dayPart(item.start) < day ? 0 : minutesOf(item.start)
      const to = dayPart(item.end) > day ? DAY : minutesOf(item.end)
      // Clocks set back in between can end it before it starts.
      return { item, from, to: Math.max(from, to) }
    })
    .sort((a, b) => a.from - b.from || b.to - a.to)

/** A segment and where it stands beside those at the same time. */
export interface Placed extends Segment {
  lane: number
  /** How many share the width. */
  lanes: number
}

/**
 * Puts segments that overlap side by side. Each takes at least `least`
 * minutes of height, as drawn, so a short one is not under the next; one
 * near midnight is drawn up from it.
 */
export function placed(segments: Segment[], least: number): Placed[] {
  const drawn = segments
    .map((segment) => {
      const from = Math.min(segment.from, DAY - least)
      return { ...segment, from, to: Math.max(segment.to, from + least) }
    })
    .sort((a, b) => a.from - b.from || b.to - a.to)
  const result: Placed[] = []
  let group: Placed[] = []
  /** When each lane of the group is free again. */
  let free: number[] = []
  const close = () => {
    for (const one of group) one.lanes = free.length
    result.push(...group)
    group = []
    free = []
  }
  for (const segment of drawn) {
    if (free.every((until) => until <= segment.from)) close()
    let lane = free.findIndex((until) => until <= segment.from)
    if (lane < 0) lane = free.length
    free[lane] = segment.to
    group.push({ ...segment, lane, lanes: 1 })
  }
  close()
  return result
}
