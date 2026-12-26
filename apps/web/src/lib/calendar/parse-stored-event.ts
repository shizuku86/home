import { CalendarTampered } from './calendar-tampered'
import type { StoredEvent } from './calendar-types'
import { eventFieldsOf } from './event-fields'

/** One stored event, refused when it is not one this page wrote. */
export function parseStoredEvent(json: string): StoredEvent {
  const value = JSON.parse(json) as Partial<StoredEvent>
  const fields = eventFieldsOf(value)
  if (
    value.schema !== 1 ||
    !fields ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new CalendarTampered('a stored event is not readable')
  return {
    schema: 1,
    ...fields,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
