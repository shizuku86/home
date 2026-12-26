// The calendar's events in encrypted storage: one item per event, of kind
// `calendarEvent`, in an audience only its owner reads (docs/calendar.md).

import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { textOf } from '../text/text'
import calendarText from '../../text/calendar.gen'
import { CalendarEntries } from './calendar-entries'
import type {
  CalendarEvent,
  CalendarStore,
  StoredEvent,
} from './calendar-types'
import { eventFieldsOf } from './event-fields'

export interface SealedCalendarDeps {
  store: CalendarStore
  audienceId: string
  now?: () => number
}

const say = textOf(calendarText)

const eventOf = (id: string, e: StoredEvent): CalendarEvent => ({
  id,
  title: e.title,
  allDay: e.allDay,
  start: e.start,
  end: e.end,
  location: e.location,
  memo: e.memo,
  repeat: e.repeat,
  until: e.until,
  createdAt: isoOf(e.createdAt),
  updatedAt: isoOf(e.updatedAt),
})

/** The fields given, checked; refused with what to fix. */
function fieldsOf(input: unknown) {
  const fields = eventFieldsOf(input)
  if (!fields) throw new RecordRefused(say('refused.invalid'))
  return fields
}

export function createSealedCalendar(deps: SealedCalendarDeps) {
  const now = deps.now ?? (() => Date.now())
  const entries = new CalendarEntries(deps.store, deps.audienceId)

  /** Every event, in the order they were made. */
  async function list(): Promise<CalendarEvent[]> {
    await entries.refresh()
    return entries
      .live()
      .sort(([, a], [, b]) => a.value.createdAt - b.value.createdAt)
      .map(([id, e]) => eventOf(id, e.value))
  }

  /**
   * Keeps a new event. Sent again with the same `id` (its answer was
   * lost), it is the event already kept: nothing is written twice.
   */
  async function add(id: string, input: unknown): Promise<CalendarEvent> {
    const fields = fieldsOf(input)
    await entries.refresh()
    return entries.change(() => {
      const written = entries.get(id)
      if (written)
        return { changes: [], result: () => eventOf(id, written.value) }
      const at = now()
      const next: StoredEvent = {
        schema: 1,
        ...fields,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [entries.write(id, 0n, next)],
        result: () => eventOf(id, next),
      }
    })
  }

  /** Rewrites an event, unless it changed since `seen` was read. */
  async function update(
    seen: CalendarEvent,
    input: unknown,
  ): Promise<CalendarEvent> {
    const fields = fieldsOf(input)
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(say('refused.changed'))
      const next: StoredEvent = {
        ...entry.value,
        ...fields,
        updatedAt: nextUpdated(now(), entry.value.updatedAt),
      }
      return {
        changes: [entries.write(seen.id, entry.version, next)],
        result: () => eventOf(seen.id, next),
      }
    })
  }

  /** Deletes an event (every repeat), unless it changed since `seen`. */
  async function remove(seen: CalendarEvent): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(say('refused.changed'))
      return {
        changes: [entries.write(seen.id, entry.version)],
        result: () => undefined,
      }
    })
  }

  return { list, add, update, remove }
}

export type SealedCalendar = ReturnType<typeof createSealedCalendar>
