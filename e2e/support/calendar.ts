import { createSealedCalendar } from '../../apps/web/src/lib/calendar/sealed-calendar'
import type { Owner } from './owner'

/**
 * The owner's encrypted calendar, opened in the test with their keys: to
 * put events in before the page opens, and to read what it saved.
 */
export async function calendarOf(owner: Owner) {
  const audienceId = await owner.space('calendar')
  return createSealedCalendar({ store: owner.store, audienceId })
}
