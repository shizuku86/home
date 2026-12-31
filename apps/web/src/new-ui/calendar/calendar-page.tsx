import { useEffect, useMemo, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { Plus } from 'lucide-react'

import {
  dayPart,
  minutesOf,
  today as todayOf,
  weekdayOf,
} from '#/lib/calendar/calendar-days'
import { calendarRoute } from '#/lib/calendar/calendar-route'
import type { CalendarEvent } from '#/lib/calendar/calendar-types'
import {
  calendarViews,
  daysShown,
  stepped,
  viewOf,
} from '#/lib/calendar/calendar-view'
import type { CalendarView } from '#/lib/calendar/calendar-view'
import { recordKinds } from '#/lib/calendar/life-records'
import type { RecordKind } from '#/lib/calendar/life-records'
import { occurrencesIn } from '#/lib/calendar/occurrences'
import { eventItem, itemsOn, recordItem } from '#/lib/calendar/timeline'
import type { CalendarItem } from '#/lib/calendar/timeline'
import { timeValue } from '#/lib/sleep/moment-input'
import { readStored, writeStored } from '#/lib/stored'
import { weekdayNames } from '#/lib/text/weekday-names'
import { cn } from '#/lib/utils'
import { NewSpaceGate } from '../keys/new-space-gate'
import { NewButton } from '../new-button'
import { NewChoice } from '../new-choice'
import { NewFrame } from '../new-frame'
import { CalendarSteps, RecordChecks } from './calendar-toolbar'
import { DayList } from './day-list'
import { EventDeleteDialog, EventFormDialog } from './event-dialogs'
import { MonthGrid } from './month-grid'
import { RecordDialog } from './record-dialog'
import { TimeGrid } from './time-grid'
import { useCalendar } from './use-calendar'
import { useLifeRecords } from './use-life-records'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)
const route = getRouteApi('/calendar')

/**
 * カレンダー (docs/calendar.md): the events, and what was done as 生活's
 * records say, by the month, week or day, or in a list. Only their owner
 * sees them.
 */
export function CalendarPage() {
  return (
    <NewFrame wide title={say('title')}>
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
  | { what: 'add'; day: string; time?: string }
  | { what: 'edit'; event: CalendarEvent }
  | { what: 'delete'; event: CalendarEvent }
  /** By its key: shown as it is now, and only while it is there. */
  | { what: 'record'; key: string }

/** The view last used, and the kinds of records left out, kept here. */
const VIEW_KEY = 'calendar:view'
const HIDDEN_KEY = 'calendar:hidden-records'

function hiddenKept(): RecordKind[] {
  const kept = readStored<unknown>('local', HIDDEN_KEY)
  return Array.isArray(kept)
    ? recordKinds.filter((kind) => kept.includes(kind))
    : []
}

/** Now, again every minute: a sleep goes on, and the day turns. */
function useMinute() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

const partsOf = (day: string) => ({
  year: Number(day.slice(0, 4)),
  month: Number(day.slice(5, 7)),
  day: Number(day.slice(8, 10)),
  weekday: weekdayNames()[weekdayOf(day)],
})

const headingOf = (day: string) => {
  const { month, day: date, weekday } = partsOf(day)
  return say('day.heading', { month, day: date, weekday })
}

function titleOf(view: CalendarView, day: string, days: string[]) {
  const { year, month } = partsOf(day)
  if (view === 'day') return say('day.title', partsOf(day))
  if (view !== 'week') return say('month', { year, month })
  const [first, last] = [partsOf(days[0]), partsOf(days[6])]
  const dateOf = (parts: typeof first) =>
    say('week.title-day', {
      year: parts.year,
      month: parts.month,
      day: parts.day,
    })
  return say('week.title', {
    from: dateOf(first),
    // The year is said again only when it changes within the week.
    to:
      first.year === last.year
        ? say('week.title-end', { month: last.month, day: last.day })
        : dateOf(last),
  })
}

function Calendar() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const { events, busy, change, error, notice } = useCalendar()
  const now = useMinute()
  const life = useLifeRecords(now)
  const today = todayOf(now)
  const [keptView] = useState(() => viewOf(readStored('local', VIEW_KEY)))
  const view = search.view ?? keptView ?? 'month'
  const chosen = search.day ?? today
  const [hidden, setHidden] = useState(hiddenKept)
  const [open, setOpen] = useState<Open>()
  const days = useMemo(() => daysShown(view, chosen), [view, chosen])
  const items = useMemo(() => {
    const [first, last] = [days[0], days[days.length - 1]]
    return [
      ...occurrencesIn(events ?? [], first, last).map(eventItem),
      ...life.records
        .filter(
          (record) =>
            !hidden.includes(record.kind) &&
            dayPart(record.start) <= last &&
            first <= dayPart(record.end),
        )
        .map(recordItem),
    ]
  }, [events, life.records, hidden, days])

  // Kept in the address, so coming back from a record's page finds the
  // same days.
  const show = (next: { view?: CalendarView; day?: string }) => {
    if (next.view) writeStored('local', VIEW_KEY, next.view)
    void navigate({
      search: { view: next.view ?? view, day: next.day ?? chosen },
      replace: true,
      resetScroll: false,
    })
  }
  const openItem = (item: CalendarItem) =>
    setOpen(
      item.what === 'event'
        ? { what: 'edit', event: item.occurrence.event }
        : { what: 'record', key: item.key },
    )
  const openRecord =
    open?.what === 'record'
      ? life.records.find((record) => record.key === open.key)
      : undefined
  const title = titleOf(view, chosen, days)
  const failed = error || life.error
  const loading = !events || life.loading
  return (
    <>
      <CalendarSteps
        title={title}
        view={view}
        onToday={() => show({ day: today })}
        onStep={(by) => show({ day: stepped(view, chosen, by, today) })}
      />
      <div className="flex items-center gap-2 px-4 py-2">
        <NewChoice<CalendarView>
          legend={say('view')}
          legendClassName="hidden sm:inline"
          options={calendarViews.map((value) => ({
            value,
            label: say(`view.${value}`),
          }))}
          value={view}
          onChange={(next) => show({ view: next })}
        />
        <NewButton
          disabled={busy || !events}
          className="ml-auto h-9 shrink-0 gap-1 px-3 text-n-sm sm:px-4"
          onClick={() => setOpen({ what: 'add', day: chosen })}
        >
          <Plus aria-hidden="true" className="size-4" />
          {say('add')}
        </NewButton>
      </div>
      <RecordChecks
        hidden={hidden}
        onChange={(next) => {
          setHidden(next)
          writeStored('local', HIDDEN_KEY, next)
        }}
      />
      {/* Always in place, so the days do not jump as it changes. */}
      <p
        role={failed ? 'alert' : 'status'}
        className={cn(
          'min-h-6 border-b border-n-line px-4 pb-1 text-n-xs',
          failed ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {failed || notice || (life.loading ? say('records.loading') : '')}
      </p>
      {view === 'month' && (
        <>
          <MonthGrid
            month={`${chosen.slice(0, 7)}-01`}
            days={days}
            items={items}
            chosen={chosen}
            today={today}
            onChoose={(day) => show({ day })}
          />
          <section aria-labelledby="calendar-day-heading">
            <h2
              id="calendar-day-heading"
              className="px-4 py-3 text-n-lg font-bold"
            >
              {headingOf(chosen)}
            </h2>
            <DayItems
              day={chosen}
              items={itemsOn(items, chosen)}
              loading={loading}
              onOpen={openItem}
            />
          </section>
        </>
      )}
      {(view === 'week' || view === 'day') && (
        <TimeGrid
          label={title}
          days={days}
          items={items}
          today={today}
          nowMinutes={minutesOf(`${today}T${timeValue(now)}`)}
          onOpen={openItem}
          onOpenDay={
            view === 'week' ? (day) => show({ view: 'day', day }) : undefined
          }
          onAdd={(day, time) => {
            if (events && !busy) setOpen({ what: 'add', day, time })
          }}
        />
      )}
      {view === 'list' && (
        <MonthList
          days={days}
          items={items}
          loading={loading}
          onOpen={openItem}
        />
      )}
      {openRecord && (
        <RecordDialog record={openRecord} onClose={() => setOpen(undefined)} />
      )}
      {open?.what === 'add' && (
        <EventFormDialog
          day={open.day}
          time={open.time}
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

/** A day's lines, or that there are none. */
function DayItems({
  day,
  items,
  loading,
  onOpen,
}: {
  day: string
  items: CalendarItem[]
  loading: boolean
  onOpen: (item: CalendarItem) => void
}) {
  if (items.length)
    return (
      <DayList
        day={day}
        items={items}
        label={say('day.items', { day: headingOf(day) })}
        onOpen={onOpen}
      />
    )
  return (
    <p className="px-4 pb-8 text-n-muted">
      {loading ? say('opening') : say('day.empty')}
    </p>
  )
}

/** 一覧: the days of the month with something on them, as a diary. */
function MonthList({
  days,
  items,
  loading,
  onOpen,
}: {
  days: string[]
  items: CalendarItem[]
  loading: boolean
  onOpen: (item: CalendarItem) => void
}) {
  const filled = days
    .map((day) => ({ day, here: itemsOn(items, day) }))
    .filter(({ here }) => here.length)
  if (!filled.length)
    return (
      <p className="px-4 py-10 text-center text-n-muted">
        {loading ? say('opening') : say('list.empty')}
      </p>
    )
  return filled.map(({ day, here }) => (
    <section key={day} aria-label={headingOf(day)}>
      <h3 className="px-4 pt-4 pb-2 font-bold">{headingOf(day)}</h3>
      <DayList
        day={day}
        items={here}
        label={say('day.items', { day: headingOf(day) })}
        onOpen={onOpen}
      />
    </section>
  ))
}
