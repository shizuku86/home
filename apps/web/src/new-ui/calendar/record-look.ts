import { BedDouble, Moon, Scale, Sparkles, Sun, Utensils } from 'lucide-react'

import { dayPart } from '#/lib/calendar/calendar-days'
import type { LifeRecord, RecordKind } from '#/lib/calendar/life-records'
import { isTimed } from '#/lib/calendar/life-records'
import type { CalendarItem } from '#/lib/calendar/timeline'
import { hoursText } from '#/lib/sleep/nights'
import { kgText } from '#/lib/weight/weight-values'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

export const recordIcons = {
  sleep: BedDouble,
  routine: Sun,
  evening: Moon,
  cleaning: Sparkles,
  meal: Utensils,
  weight: Scale,
} as const satisfies Record<RecordKind, unknown>

/** Where the records of each kind are written and corrected. */
export const recordPages = {
  sleep: '/life/sleep',
  routine: '/life',
  evening: '/life',
  cleaning: '/life/cleaning',
  meal: '/life/meals',
  weight: '/life/weight',
} as const satisfies Record<RecordKind, string>

/** The name of a record, such as 睡眠 or 昼寝. */
export const recordTitle = (record: LifeRecord) =>
  record.kind === 'sleep' && record.nap
    ? say('record.nap')
    : say(`record.${record.kind}`)

/** What a record says beside its name: how long, how much, what. */
export function recordDetail(record: LifeRecord): string {
  switch (record.kind) {
    case 'sleep':
      if (record.missing === 'end') return say('record.no-end')
      if (record.missing === 'start') return say('record.no-start')
      return record.ongoing
        ? say('record.ongoing', { length: hoursText(record.minutes! / 60) })
        : hoursText(record.minutes! / 60)
    case 'routine':
    case 'evening':
    case 'cleaning':
      return record.items
        .map((item) => item.label ?? say('record.removed'))
        .join(say('record.join'))
    case 'meal':
      return record.text
    case 'weight':
      return kgText(record.kg)
  }
}

export const shortDate = (day: string) =>
  `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`

/** When an item is, read on `day`: the date is said of another day. */
export function whenOf(item: CalendarItem, day: string) {
  const [startDay, endDay] = [dayPart(item.start), dayPart(item.end)]
  if (!isTimed(item)) {
    if (item.what === 'record') return ''
    return startDay === endDay
      ? say('day.all-day')
      : `${say('day.all-day')} ${say('day.until', { date: shortDate(endDay) })}`
  }
  const at = (time: string) =>
    dayPart(time) === day
      ? time.slice(11)
      : `${shortDate(time)} ${time.slice(11)}`
  return item.start === item.end
    ? at(item.start)
    : say('row.time', { start: at(item.start), end: at(item.end) })
}
