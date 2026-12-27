import { Fragment } from 'react'

import { weekdayOf } from '#/lib/calendar/calendar-days'
import { isTimed } from '#/lib/calendar/life-records'
import { DAY, itemsOn, placed, segmentsOn } from '#/lib/calendar/timeline'
import type { CalendarItem, Placed } from '#/lib/calendar/timeline'
import { weekdayNames } from '#/lib/text/weekday-names'
import { cn } from '#/lib/utils'
import { recordDetail, recordIcons, recordTitle, whenOf } from './record-look'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/** The height of an hour, in pixels. */
const HOUR = 44
/** The least a block takes, in minutes: one line of its name. */
const LEAST = 28

const y = (minutes: number) => (minutes / 60) * HOUR

const titleOf = (item: CalendarItem) =>
  item.what === 'event' ? item.occurrence.event.title : recordTitle(item.record)

/** What opens an item, said with when it is (a block has no list to say it). */
const openLabel = (item: CalendarItem, day: string) =>
  `${
    item.what === 'event'
      ? say('row.open', { title: titleOf(item) })
      : say('record.open', { title: titleOf(item) })
  } ${whenOf(item, day)}`.trim()

const itemLook = (item: CalendarItem) =>
  item.what === 'event'
    ? 'bg-n-accent/15 text-n-ink border-l-2 border-n-accent hover:bg-n-accent/25'
    : item.record.kind === 'sleep'
      ? 'bg-n-sleep text-white hover:opacity-90'
      : 'border border-n-line bg-n-surface text-n-ink hover:bg-n-line'

/**
 * A week or a day down the hours, midnight to midnight: each event and
 * each record a block as long as it took, those of no known time in a row
 * above. Pressing an empty hour adds an event there (with the keyboard,
 * 予定を追加).
 */
export function TimeGrid({
  label,
  days,
  items,
  today,
  nowMinutes,
  onOpen,
  onOpenDay,
  onAdd,
}: {
  label: string
  days: string[]
  items: CalendarItem[]
  today: string
  /** The time now, in minutes from midnight. */
  nowMinutes: number
  onOpen: (item: CalendarItem) => void
  /** Shows one day of the week alone; without it, no day is named. */
  onOpenDay?: (day: string) => void
  onAdd: (day: string, time: string) => void
}) {
  const names = weekdayNames()
  const columns = {
    gridTemplateColumns: `2.25rem repeat(${days.length}, minmax(0, 1fr))`,
  }
  const untimed = days.map((day) =>
    itemsOn(items, day).filter((item) => !isTimed(item)),
  )
  const heading = (day: string) =>
    say('day.heading', {
      month: Number(day.slice(5, 7)),
      day: Number(day.slice(8, 10)),
      weekday: names[weekdayOf(day)],
    })
  return (
    <div role="group" aria-label={label}>
      {/* Only the days' names stay as the page scrolls: many things of the
          whole day would cover the hours. */}
      {onOpenDay && (
        <div
          className="sticky top-14 z-[5] grid border-b border-n-line bg-n-bg"
          style={columns}
        >
          <span />
          {days.map((day) => (
            <button
              key={day}
              type="button"
              aria-label={say('week.open-day', { day: heading(day) })}
              aria-current={day === today ? 'date' : undefined}
              className="flex flex-col items-center gap-0.5 border-l border-n-line py-1 hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent"
              onClick={() => onOpenDay(day)}
            >
              <span
                className={cn(
                  'text-n-xs text-n-muted',
                  weekdayOf(day) === 0 && 'text-n-danger',
                )}
              >
                {names[weekdayOf(day)]}
              </span>
              <span
                className={cn(
                  'grid size-7 place-items-center rounded-full text-n-sm',
                  day === today && 'bg-n-accent font-bold text-white',
                )}
              >
                {Number(day.slice(8, 10))}
              </span>
            </button>
          ))}
        </div>
      )}
      {untimed.some((one) => one.length) && (
        <div className="grid border-b border-n-line" style={columns}>
          <span className="py-1 text-center text-[10px] leading-4 text-n-muted">
            {say('grid.untimed')}
          </span>
          {days.map((day, index) => (
            <div
              key={day}
              className="grid min-w-0 content-start gap-0.5 border-l border-n-line p-0.5"
            >
              {untimed[index].map((item) => (
                <UntimedChip
                  key={item.key}
                  item={item}
                  day={day}
                  alone={days.length === 1}
                  onOpen={onOpen}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      <div
        className="relative grid"
        style={{ ...columns, height: y(DAY) }}
        data-testid="time-grid"
      >
        {Array.from({ length: 23 }, (_, i) => (
          <Fragment key={i}>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 left-9 border-t border-n-line"
              style={{ top: y((i + 1) * 60) }}
            />
            <span
              aria-hidden="true"
              className="absolute left-0 w-8 -translate-y-1/2 text-right text-[10px] text-n-muted tabular-nums"
              style={{ top: y((i + 1) * 60) }}
            >
              {i + 1}:00
            </span>
          </Fragment>
        ))}
        <span />
        {days.map((day) => (
          <div
            key={day}
            role="group"
            aria-label={heading(day)}
            data-day={day}
            className="relative border-l border-n-line"
            onClick={(event) => {
              // Only the empty hours, not a block over them.
              if (event.target !== event.currentTarget) return
              const top = event.currentTarget.getBoundingClientRect().top
              const hour = Math.floor((event.clientY - top) / HOUR)
              const within = Math.min(23, Math.max(0, hour))
              onAdd(day, `${String(within).padStart(2, '0')}:00`)
            }}
          >
            {placed(segmentsOn(items, day), LEAST).map((one) => (
              <Block
                key={one.item.key}
                placed={one}
                day={day}
                onOpen={onOpen}
              />
            ))}
            {day === today && (
              <span
                aria-hidden="true"
                data-testid="now-line"
                className="pointer-events-none absolute inset-x-0 border-t-2 border-n-danger"
                style={{ top: y(nowMinutes) }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function UntimedChip({
  item,
  day,
  alone,
  onOpen,
}: {
  item: CalendarItem
  day: string
  /** The only day shown: there is room for what the record says. */
  alone: boolean
  onOpen: (item: CalendarItem) => void
}) {
  const record = item.what === 'record' ? item.record : undefined
  const Icon = record && recordIcons[record.kind]
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={openLabel(item, day)}
      className={cn(
        'flex min-w-0 items-center gap-1 rounded-sm px-1 text-left text-[11px] leading-5 focus-visible:outline-2 focus-visible:outline-n-accent',
        itemLook(item),
      )}
      onClick={() => onOpen(item)}
    >
      {Icon && <Icon aria-hidden="true" className="size-3 shrink-0" />}
      <span className="truncate">
        {record
          ? alone
            ? `${titleOf(item)} ${recordDetail(record)}`
            : recordDetail(record)
          : titleOf(item)}
      </span>
    </button>
  )
}

function Block({
  placed: { item, from, to, lane, lanes },
  day,
  onOpen,
}: {
  placed: Placed
  day: string
  onOpen: (item: CalendarItem) => void
}) {
  const height = y(to - from)
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={openLabel(item, day)}
      data-kind={item.what === 'event' ? 'event' : item.record.kind}
      className={cn(
        'absolute flex flex-col items-stretch overflow-hidden rounded-sm px-1 py-0.5 text-left text-[11px] leading-4 focus-visible:z-[1] focus-visible:outline-2 focus-visible:outline-n-accent',
        itemLook(item),
      )}
      style={{
        top: y(from),
        height: height - 1,
        left: `calc(${(lane / lanes) * 100}% + 1px)`,
        width: `calc(${100 / lanes}% - 2px)`,
      }}
      onClick={() => onOpen(item)}
    >
      <span className="truncate font-bold">{titleOf(item)}</span>
      {height >= 36 && item.what === 'record' && (
        <span className="line-clamp-2">{recordDetail(item.record)}</span>
      )}
      {height >= (item.what === 'record' ? 68 : 36) && (
        <span
          className={cn(
            'tabular-nums opacity-80',
            // Two lines only where both fit.
            height >= (item.what === 'record' ? 84 : 54)
              ? 'line-clamp-2'
              : 'truncate',
          )}
        >
          {whenOf(item, day)}
        </span>
      )}
    </button>
  )
}
