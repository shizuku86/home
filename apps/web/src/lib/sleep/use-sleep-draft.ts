import { useState } from 'react'

import { dateValue, joinDateTime, timeValue } from './moment-input'
import type { SleepInput, SleepRecord } from './sleep-types'

// One sleep being typed: when it began (おやすみ), when it ended (おはよう)
// or how long it lasted, and whether it was a nap. The look is the page's
// own: the current form (`components/sleep-session-form.tsx`) and the new
// UI's share this.

const hour = 3_600_000
const minute = 60_000

interface Moment {
  date: string
  time: string
  /** Set by hand: no longer moved to follow the other end. */
  dateTouched: boolean
}

function momentOf(value: string | null): Moment {
  const date = value ? new Date(value) : new Date()
  return {
    date: dateValue(date),
    time: value ? timeValue(date) : '',
    dateTouched: !!value,
  }
}

const addDays = (date: Date, days: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/**
 * When the sleep began and ended, from what was typed:
 * - a start time still to come, with its date left alone, is last night's;
 * - an end time with its date left alone follows the start (the next day
 *   when the clock is earlier than the start);
 * - with the length of the sleep given instead, the end is start + length.
 */
function resolve(
  start: Moment,
  end: Moment,
  length: { hours: string; minutes: string },
  lead: 'end' | 'length',
  isNew: boolean,
  now: Date,
) {
  let startAt = start.time ? joinDateTime(start.date, start.time) : null
  if (startAt && isNew && !start.dateTouched && startAt > now)
    startAt = addDays(startAt, -1)
  const lengthMs =
    length.hours || length.minutes
      ? Number(length.hours || 0) * hour + Number(length.minutes || 0) * minute
      : null
  let endAt: Date | null | undefined = null
  if (lead === 'length') {
    if (startAt && lengthMs) endAt = new Date(startAt.getTime() + lengthMs)
  } else if (end.time) {
    if (end.dateTouched) endAt = joinDateTime(end.date, end.time)
    else {
      endAt = joinDateTime(startAt ? dateValue(startAt) : end.date, end.time)
      if (endAt && startAt && endAt <= startAt) endAt = addDays(endAt, 1)
      if (endAt && !startAt && isNew && endAt > now) endAt = addDays(endAt, -1)
    }
  }
  return { startAt, endAt }
}

/** Why what was typed cannot be saved. */
export type SleepDraftProblem = 'no-date' | 'no-time' | 'order' | 'future'

export function useSleepDraft(record?: SleepRecord) {
  const isNew = !record
  const [start, setStart] = useState(() => momentOf(record?.sleptAt ?? null))
  const [end, setEnd] = useState(() => momentOf(record?.wokeAt ?? null))
  const [length, setLength] = useState({ hours: '', minutes: '' })
  const [lead, setLead] = useState<'end' | 'length'>('end')
  const [nap, setNap] = useState(record?.nap === true)
  const now = new Date()
  const { startAt, endAt } = resolve(start, end, length, lead, isNew, now)
  const shownStart = startAt
    ? { date: dateValue(startAt), time: timeValue(startAt) }
    : start
  const shownEnd = endAt
    ? { date: dateValue(endAt), time: timeValue(endAt) }
    : lead === 'length'
      ? { date: end.date, time: '' }
      : end
  const span =
    startAt && endAt && endAt > startAt
      ? Math.round((endAt.getTime() - startAt.getTime()) / minute)
      : undefined
  const shownLength =
    lead === 'length'
      ? length
      : span === undefined
        ? { hours: '', minutes: '' }
        : { hours: String(Math.floor(span / 60)), minutes: String(span % 60) }

  // Typing in one end keeps the other as it is now shown.
  const keepEnd = () => ({ ...end, ...shownEnd })

  return {
    shownStart,
    shownEnd,
    shownLength,
    nap,
    setNap,
    setStartTime(time: string) {
      if (lead === 'end') setEnd(keepEnd())
      setStart({ ...start, ...shownStart, time })
    },
    setStartDate(date: string) {
      if (lead === 'end') setEnd(keepEnd())
      setStart({ ...start, date, dateTouched: true })
    },
    setHours(hours: string) {
      setLead('length')
      setLength({ ...shownLength, hours })
    },
    setMinutes(minutes: string) {
      setLead('length')
      setLength({ ...shownLength, minutes })
    },
    setEndTime(time: string) {
      setLead('end')
      setEnd({ ...keepEnd(), time })
    },
    setEndDate(date: string) {
      setLead('end')
      setEnd({ ...keepEnd(), date, dateTouched: true })
    },
    /** The sleep to save, or why it cannot be. */
    check(): { input: SleepInput } | { problem: SleepDraftProblem } {
      const at = new Date()
      if (startAt === undefined || endAt === undefined)
        return { problem: 'no-date' }
      if (!startAt && !endAt) return { problem: 'no-time' }
      if (startAt && endAt && endAt <= startAt) return { problem: 'order' }
      if ((startAt && startAt > at) || (endAt && endAt > at))
        return { problem: 'future' }
      return {
        input: {
          sleptAt: startAt?.toISOString() ?? null,
          wokeAt: endAt?.toISOString() ?? null,
          nap,
        },
      }
    },
  }
}
