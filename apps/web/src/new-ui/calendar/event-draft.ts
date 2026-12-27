import {
  addDays,
  dayNumber,
  dayOf,
  dayPart,
} from '#/lib/calendar/calendar-days'
import type {
  CalendarEvent,
  EventFields,
  Repeat,
} from '#/lib/calendar/calendar-types'
import { eventFieldsOf } from '#/lib/calendar/event-fields'

/** The event being written, as its fields show it. */
export interface EventDraft {
  title: string
  allDay: boolean
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  repeat: Repeat
  until: string
  location: string
  memo: string
}

/** A new event on the day, an hour long: from 10:00, or the time given. */
export const draftOn = (day: string, time = '10:00') =>
  movedStartTime(newDraft(day), time)

const newDraft = (day: string): EventDraft => ({
  title: '',
  allDay: false,
  startDate: day,
  startTime: '10:00',
  endDate: day,
  endTime: '11:00',
  repeat: 'none',
  until: '',
  location: '',
  memo: '',
})

export function draftOf(event: CalendarEvent): EventDraft {
  return {
    title: event.title,
    allDay: event.allDay,
    startDate: dayPart(event.start),
    startTime: event.allDay ? '10:00' : event.start.slice(11),
    endDate: dayPart(event.end),
    endTime: event.allDay ? '11:00' : event.end.slice(11),
    repeat: event.repeat,
    until: event.until ?? '',
    location: event.location,
    memo: event.memo,
  }
}

/** The fields to keep, or undefined while they cannot be kept. */
export function fieldsOfDraft(draft: EventDraft): EventFields | undefined {
  return eventFieldsOf({
    title: draft.title,
    allDay: draft.allDay,
    start: draft.allDay
      ? draft.startDate
      : `${draft.startDate}T${draft.startTime}`,
    end: draft.allDay ? draft.endDate : `${draft.endDate}T${draft.endTime}`,
    location: draft.location,
    memo: draft.memo,
    repeat: draft.repeat,
    until: draft.repeat === 'none' || !draft.until ? null : draft.until,
  })
}

/** Whether the end, as typed, is before the start. */
export function endsBefore(draft: EventDraft) {
  if (!draft.startDate || !draft.endDate) return false
  if (draft.endDate !== draft.startDate) return draft.endDate < draft.startDate
  return !draft.allDay && draft.endTime < draft.startTime
}

/**
 * A new start day: the end moves with it, keeping the event's length in
 * days (a day's event stays a day).
 */
export function movedStart(draft: EventDraft, startDate: string): EventDraft {
  const from = dayNumber(draft.startDate)
  const to = dayNumber(startDate)
  const end = dayNumber(draft.endDate)
  if (from === undefined || to === undefined || end === undefined)
    return { ...draft, startDate }
  return { ...draft, startDate, endDate: dayOf(end + (to - from)) }
}

/** A new start time: the end moves with it, keeping the length. */
export function movedStartTime(draft: EventDraft, startTime: string) {
  if (!/^\d\d:\d\d$/.test(startTime) || !/^\d\d:\d\d$/.test(draft.startTime))
    return { ...draft, startTime }
  const minutes = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
  const length =
    ((dayNumber(draft.endDate) ?? 0) - (dayNumber(draft.startDate) ?? 0)) *
      1440 +
    minutes(draft.endTime) -
    minutes(draft.startTime)
  if (length < 0) return { ...draft, startTime }
  const end = minutes(startTime) + length
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    ...draft,
    startTime,
    endDate: addDays(draft.startDate, Math.floor(end / 1440)),
    endTime: `${pad(Math.floor((end % 1440) / 60))}:${pad(end % 60)}`,
  }
}
