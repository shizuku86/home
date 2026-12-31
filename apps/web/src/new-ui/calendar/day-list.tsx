import { MapPin, Repeat2 } from 'lucide-react'

import type { CalendarItem } from '#/lib/calendar/timeline'
import { cn } from '#/lib/utils'
import { recordDetail, recordIcons, recordTitle, whenOf } from './record-look'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/** What is on a day, one line each: pressed, a line opens. */
export function DayList({
  day,
  items,
  label,
  onOpen,
}: {
  day: string
  items: CalendarItem[]
  label: string
  onOpen: (item: CalendarItem) => void
}) {
  return (
    <ul aria-label={label} className="border-t border-n-line">
      {items.map((item) => (
        <li key={item.key} className="border-b border-n-line">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={
              item.what === 'event'
                ? say('row.open', { title: item.occurrence.event.title })
                : say('record.open', { title: recordTitle(item.record) })
            }
            className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent"
            onClick={() => onOpen(item)}
          >
            <span className="w-24 shrink-0 text-n-sm text-n-muted tabular-nums">
              {whenOf(item, day)}
            </span>
            {item.what === 'event' ? (
              <EventBody item={item} />
            ) : (
              <RecordBody item={item} />
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}

function EventBody({
  item,
}: {
  item: Extract<CalendarItem, { what: 'event' }>
}) {
  const { event } = item.occurrence
  return (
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
  )
}

function RecordBody({
  item: { record },
}: {
  item: Extract<CalendarItem, { what: 'record' }>
}) {
  const Icon = recordIcons[record.kind]
  return (
    <span className="grid min-w-0 flex-1 gap-0.5">
      <span className="flex items-center gap-1.5">
        <Icon
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0',
            record.kind === 'sleep' ? 'text-n-sleep' : 'text-n-muted',
          )}
        />
        <span className="truncate">{recordTitle(record)}</span>
      </span>
      <span className="line-clamp-2 text-n-sm [overflow-wrap:anywhere] whitespace-pre-line text-n-muted">
        {recordDetail(record)}
      </span>
    </span>
  )
}
