import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, MapPin, Plus, Repeat2 } from 'lucide-react'

import {
  addMonths,
  dayPart,
  today as todayOf,
  weekdayOf,
} from '#/lib/calendar/calendar-days'
import { calendarRoute } from '#/lib/calendar/calendar-route'
import type { CalendarEvent } from '#/lib/calendar/calendar-types'
import { isOn, occurrencesIn } from '#/lib/calendar/occurrences'
import type { Occurrence } from '#/lib/calendar/occurrences'
import { weekdayNames } from '#/lib/text/weekday-names'
import { cn } from '#/lib/utils'
import { NewSpaceGate } from '../keys/new-space-gate'
import { NewButton } from '../new-button'
import { NewFrame } from '../new-frame'
import { EventDeleteDialog, EventFormDialog } from './event-dialogs'
import { gridDays, MonthGrid } from './month-grid'
import { useCalendar } from './use-calendar'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/**
 * カレンダー (docs/calendar.md): a month as on a wall calendar, and under
 * it the events of the day chosen. Only their owner sees them.
 */
export function CalendarPage() {
  return (
    <NewFrame title={say('title')}>
      <NewSpaceGate
        route={calendarRoute}
        name={say('title')}
        opening={say('opening')}
      >
        <Calendar />
      </NewSpaceGate>
    </NewFrame>
  )
}

type Open =
  | { what: 'add' }
  | { what: 'edit'; event: CalendarEvent }
  | { what: 'delete'; event: CalendarEvent }

function Calendar() {
  const { events, busy, change, error, notice } = useCalendar()
  const [today] = useState(() => todayOf())
  const [chosen, setChosen] = useState(today)
  const [month, setMonth] = useState(() => `${today.slice(0, 7)}-01`)
  const [open, setOpen] = useState<Open>()
  const days = useMemo(() => gridDays(month), [month])
  const occurrences = useMemo(
    () => (events ? occurrencesIn(events, days[0], days[days.length - 1]) : []),
    [events, days],
  )
  // The day chosen may be outside the six weeks once the month moves.
  const chosenOccurrences = useMemo(
    () =>
      events
        ? occurrencesIn(events, chosen, chosen).filter((o) => isOn(o, chosen))
        : [],
    [events, chosen],
  )
  const [year, monthNumber] = [
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)),
  ]
  const choose = (day: string) => {
    setChosen(day)
    setMonth(`${day.slice(0, 7)}-01`)
  }
  return (
    <>
      <div className="flex items-center gap-1 border-b border-n-line px-2 py-2">
        <h2
          className="min-w-0 flex-1 px-2 text-n-lg font-bold"
          aria-live="polite"
        >
          {say('month', { year, month: monthNumber })}
        </h2>
        <NewButton
          look="secondary"
          className="h-8 px-3 text-n-sm"
          onClick={() => choose(today)}
        >
          {say('month.today')}
        </NewButton>
        <button
          type="button"
          aria-label={say('month.previous')}
          className="grid size-9 place-items-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          aria-label={say('month.next')}
          className="grid size-9 place-items-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <MonthGrid
        month={month}
        days={days}
        occurrences={occurrences}
        chosen={chosen}
        today={today}
        onChoose={choose}
      />
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'px-4 text-n-sm',
          error ? 'text-n-danger' : 'text-n-muted',
          (error || notice) && 'py-2',
        )}
      >
        {error || notice}
      </p>
      <section aria-labelledby="calendar-day-heading">
        <div className="flex items-center gap-2 px-4 py-3">
          <h2
            id="calendar-day-heading"
            className="min-w-0 flex-1 text-n-lg font-bold"
          >
            {say('day.heading', {
              month: Number(chosen.slice(5, 7)),
              day: Number(chosen.slice(8, 10)),
              weekday: weekdayNames()[weekdayOf(chosen)],
            })}
          </h2>
          <NewButton
            disabled={busy || !events}
            className="h-9 gap-1 px-4"
            onClick={() => setOpen({ what: 'add' })}
          >
            <Plus aria-hidden="true" className="size-4" />
            {say('add')}
          </NewButton>
        </div>
        {!events ? (
          <p role="status" className="px-4 py-8 text-center text-n-muted">
            {say('opening')}
          </p>
        ) : !chosenOccurrences.length ? (
          <p className="px-4 pb-8 text-n-muted">{say('day.empty')}</p>
        ) : (
          <ul className="border-t border-n-line">
            {chosenOccurrences.map((o) => (
              <EventRow
                key={o.key}
                occurrence={o}
                onOpen={() => setOpen({ what: 'edit', event: o.event })}
              />
            ))}
          </ul>
        )}
      </section>
      {open?.what === 'add' && (
        <EventFormDialog
          day={chosen}
          busy={busy}
          onChange={change}
          onClose={() => setOpen(undefined)}
        />
      )}
      {open?.what === 'edit' && (
        <EventFormDialog
          event={open.event}
          day={chosen}
          busy={busy}
          onChange={change}
          onDelete={() => setOpen({ what: 'delete', event: open.event })}
          onClose={() => setOpen(undefined)}
        />
      )}
      {open?.what === 'delete' && (
        <EventDeleteDialog
          event={open.event}
          onChange={change}
          onClose={() => setOpen({ what: 'edit', event: open.event })}
          onDeleted={() => setOpen(undefined)}
        />
      )}
    </>
  )
}

const shortDate = (day: string) =>
  `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`

/** When an occurrence is, as its row says it. */
function whenOf(o: Occurrence) {
  const startDay = dayPart(o.start)
  const endDay = dayPart(o.end)
  if (o.event.allDay)
    return startDay === endDay
      ? say('day.all-day')
      : `${say('day.all-day')} ${say('day.until', { date: shortDate(endDay) })}`
  const start = o.start.slice(11)
  const end = o.end.slice(11)
  return say('row.time', {
    start,
    end: startDay === endDay ? end : `${shortDate(endDay)} ${end}`,
  })
}

/** One event of the day chosen: pressed, it opens to be changed. */
function EventRow({
  occurrence,
  onOpen,
}: {
  occurrence: Occurrence
  onOpen: () => void
}) {
  const { event } = occurrence
  return (
    <li className="border-b border-n-line">
      <button
        type="button"
        aria-label={say('row.open', { title: event.title })}
        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
        onClick={onOpen}
      >
        <span className="w-24 shrink-0 text-n-sm text-n-muted tabular-nums">
          {whenOf(occurrence)}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex items-center gap-1 font-bold">
            <span className="truncate">{event.title}</span>
            {event.repeat !== 'none' && (
              <Repeat2
                aria-label={say(`repeat.${event.repeat}`)}
                className="size-4 shrink-0 text-n-muted"
              />
            )}
          </span>
          {event.location && (
            <span className="flex items-center gap-1 text-n-sm text-n-muted">
              <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">{event.location}</span>
            </span>
          )}
          {event.memo && (
            <span className="line-clamp-2 text-n-sm whitespace-pre-wrap text-n-muted">
              {event.memo}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}
