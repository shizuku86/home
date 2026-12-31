import { createFileRoute } from '@tanstack/react-router'

import { calendarSearchOf } from '#/lib/calendar/calendar-view'
import { CalendarPage } from '#/new-ui/calendar/calendar-page'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/** カレンダー in the new UI (docs/calendar.md). */
export const Route = createFileRoute('/calendar')({
  head: () => ({ meta: [{ title: say('title') }] }),
  validateSearch: calendarSearchOf,
  component: CalendarPage,
})
