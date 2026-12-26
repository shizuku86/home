import { useSpaceRecords } from '#/components/records/use-space-records'
import { calendarRoute } from '#/lib/calendar/calendar-route'
import type { SealedCalendar } from '#/lib/calendar/sealed-calendar'

const pick = (engine: SealedCalendar) => engine
const load = (calendar: SealedCalendar) => calendar.list()

/** The events of the calendar open now, and the changes to them. */
export function useCalendar() {
  const { data, ...rest } = useSpaceRecords({
    route: calendarRoute,
    pick,
    load,
  })
  return { events: data, ...rest }
}

export type CalendarChange = ReturnType<typeof useCalendar>['change']
