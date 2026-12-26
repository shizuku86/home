import { SpaceRoute } from '../sealed-space/space-route'
import { textOf } from '../text/text'
import calendarText from '../../text/calendar.gen'
import type { SealedCalendar } from './sealed-calendar'

// The calendar's events, encrypted and opened in this tab by the
// SealedCalendarProvider; the page reaches them through here.

const say = textOf(calendarText)

export const calendarRoute = new SpaceRoute<SealedCalendar>({
  locked: say('locked'),
  notOpened: say('not-opened'),
})
