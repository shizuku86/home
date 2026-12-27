import { useMemo } from 'react'

import { dayPart, weekdayOf } from '#/lib/calendar/calendar-days'
import { DAY, itemsOn, segmentsOn } from '#/lib/calendar/timeline'
import type { CalendarItem, Segment } from '#/lib/calendar/timeline'
import { weekdayNames } from '#/lib/text/weekday-names'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/** Names shown in a day's box before 他N件. */
const shownInBox = 3

/**
 * A month as on a wall calendar, Sunday first: each day a box with the
 * names of its events (up to three; 他N件 beyond), the day chosen ringed
 * and today filled; at its foot, the hours slept that day. A box chooses its day: one of the days, as a radio
 * button (pressed again, it stays chosen).
 */
export function MonthGrid({
  month,
  days,
  items,
  chosen,
  today,
  onChoose,
}: {
  /** The 1st of the month shown. */
  month: string
  days: string[]
  items: CalendarItem[]
  chosen: string
  today: string
  onChoose: (day: string) => void
}) {
  const names = weekdayNames()
  const byDay = useMemo(
    () =>
      new Map(
        days.map((day) => {
          const here = itemsOn(items, day)
          const events = here.flatMap((item) =>
            item.what === 'event' ? [item.occurrence] : [],
          )
          const sleeps = segmentsOn(here, day).filter(
            ({ item }) =>
              item.what === 'record' && item.record.kind === 'sleep',
          )
          return [day, { events, sleeps, records: here.length - events.length }]
        }),
      ),
    [days, items],
  )
  const [year, monthNumber] = [
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)),
  ]
  return (
    <div
      role="radiogroup"
      aria-label={say('month.grid', { year, month: monthNumber })}
      className="border-b border-n-line"
    >
      <div
        aria-hidden="true"
        className="grid grid-cols-7 border-b border-n-line"
      >
        {names.map((name, i) => (
          <span
            key={name}
            className={cn(
              'py-1.5 text-center text-n-xs text-n-muted',
              i === 0 && 'text-n-danger',
            )}
          >
            {name}
          </span>
        ))}
      </div>
      {Array.from({ length: 6 }, (_, week) => (
        <div key={week} className="grid grid-cols-7">
          {days.slice(week * 7, week * 7 + 7).map((day) => {
            const { events: here, sleeps, records } = byDay.get(day)!
            const outside = day.slice(0, 7) !== month.slice(0, 7)
            const dayNumber = Number(day.slice(8, 10))
            return (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={day === chosen}
                aria-current={day === today ? 'date' : undefined}
                aria-label={`${say('day.heading', {
                  month: Number(day.slice(5, 7)),
                  day: dayNumber,
                  weekday: names[weekdayOf(day)],
                })}${
                  here.length
                    ? ` ${say('month.has-events', { count: here.length })}`
                    : ''
                }${
                  records
                    ? ` ${say('month.has-records', { count: records })}`
                    : ''
                }`}
                data-day={day}
                className={cn(
                  'flex min-h-16 min-w-0 flex-col items-stretch gap-0.5 border-r border-b border-n-line p-0.5 text-left last:border-r-0 hover:bg-n-surface focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-n-accent sm:min-h-24 sm:p-1',
                  day === chosen && 'bg-n-surface',
                )}
                onClick={() => onChoose(day)}
              >
                <span
                  className={cn(
                    'mx-auto grid size-6 place-items-center rounded-full text-n-xs sm:mx-0',
                    outside && 'text-n-muted',
                    day === today && 'bg-n-accent font-bold text-white',
                    day === chosen && day !== today && 'ring-2 ring-n-ink',
                  )}
                >
                  {dayNumber}
                </span>
                {here.slice(0, shownInBox).map((o) => (
                  <span
                    key={o.key}
                    aria-hidden="true"
                    className={cn(
                      'truncate rounded-sm px-1 text-[11px] leading-4',
                      o.event.allDay || dayPart(o.start) !== dayPart(o.end)
                        ? 'bg-n-accent/15 text-n-ink'
                        : 'text-n-ink',
                      outside && 'opacity-60',
                    )}
                  >
                    {o.event.title}
                  </span>
                ))}
                {here.length > shownInBox && (
                  <span
                    aria-hidden="true"
                    className="px-1 text-[11px] leading-4 text-n-muted"
                  >
                    {say('month.more', { count: here.length - shownInBox })}
                  </span>
                )}
                <SleepStrip sleeps={sleeps} />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** The hours slept on a day, on a thin line from midnight to midnight. */
function SleepStrip({ sleeps }: { sleeps: Segment[] }) {
  const slept = sleeps.filter(({ from, to }) => to > from)
  if (!slept.length) return null
  return (
    <span
      aria-hidden="true"
      data-testid="sleep-strip"
      className="relative mt-auto block h-1.5 overflow-hidden rounded-full bg-n-line"
    >
      {slept.map(({ item, from, to }) => (
        <span
          key={item.key}
          className="absolute inset-y-0 bg-n-sleep"
          style={{
            left: `${(from / DAY) * 100}%`,
            width: `${((to - from) / DAY) * 100}%`,
          }}
        />
      ))}
    </span>
  )
}
