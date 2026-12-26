import { SealedEntries } from '../sealed-records/sealed-entries'
import type { SealedChange } from '../sealed-records/sealed-entries'
import { CalendarTampered } from './calendar-tampered'
import { CALENDAR_EVENT_KIND } from './calendar-types'
import type { CalendarStore, StoredEvent } from './calendar-types'
import { parseStoredEvent } from './parse-stored-event'

/** The events of one audience. */
export class CalendarEntries extends SealedEntries<
  StoredEvent,
  typeof CALENDAR_EVENT_KIND
> {
  constructor(store: CalendarStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [CALENDAR_EVENT_KIND],
      parse: (json) => parseStoredEvent(json),
      tampered: () =>
        new CalendarTampered(
          'the stored events do not match their signed index',
        ),
    })
  }

  /** An event written (or, without `value`, deleted) over `version`. */
  write(
    id: string,
    version: bigint,
    value?: StoredEvent,
  ): SealedChange<StoredEvent, typeof CALENDAR_EVENT_KIND> {
    return { id, kind: CALENDAR_EVENT_KIND, expectedVersion: version, value }
  }
}
