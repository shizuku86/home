import type { SealedStore } from '../sealed-records/sealed-store'

// The calendar's events (docs/calendar.md): each kept by its owner only.
// Times are read on each device's own wall clock, as the alarms are: an
// event at 10:00 is at 10:00 wherever the device is.

/** The kind of an event among the space's encrypted items. */
export const CALENDAR_EVENT_KIND = 18

/** What each field may hold. */
export const eventLimits = {
  title: 200,
  location: 200,
  memo: 2000,
} as const

export const repeats = ['none', 'daily', 'weekly', 'monthly', 'yearly'] as const
export type Repeat = (typeof repeats)[number]

/**
 * What an event is: a title, when, and how it repeats.
 * - All day: `start` and `end` are days (`2026-12-26`); `end` is the last
 *   day, the same as `start` for one day.
 * - Otherwise: wall-clock times (`2026-12-26T10:00`), `end` not before
 *   `start`.
 * Repeating, each time keeps the first one's length; `until` is the last
 * day one may start on (`null`: for ever).
 */
export interface EventFields {
  title: string
  allDay: boolean
  start: string
  end: string
  location: string
  memo: string
  repeat: Repeat
  until: string | null
}

export interface StoredEvent extends EventFields {
  schema: 1
  createdAt: number
  updatedAt: number
}

export interface CalendarEvent extends EventFields {
  id: string
  createdAt: string
  updatedAt: string
}

export type CalendarStore = SealedStore<typeof CALENDAR_EVENT_KIND>
