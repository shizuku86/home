import { addDays } from '../calendar/calendar-days'
import { morningOf } from '../routine/routine-morning'
import type { Span } from './span-types'

const MINUTE = 60_000

/** None is longer: one not ended by then was forgotten. */
export const SPAN_MOST_MS = 12 * 60 * MINUTE

/** Whether it still goes on at `now`. */
export const isOpen = (
  span: Pick<Span, 'startedAt' | 'endedAt'>,
  now: number,
) => span.endedAt === null && now - span.startedAt < SPAN_MOST_MS

/** The day it is of: 生活's, which begins at the hour set for it. */
export const dayOfSpan = (span: Pick<Span, 'startedAt'>, startHour: number) =>
  morningOf(new Date(span.startedAt), startHour)

/** Its whole minutes, below one said as 1; none without its end. */
export const minutesOf = (span: Pick<Span, 'startedAt' | 'endedAt'>) =>
  span.endedAt === null
    ? undefined
    : Math.max(1, Math.floor((span.endedAt - span.startedAt) / MINUTE))

export const totalMinutes = (spans: Span[]) =>
  spans.reduce((sum, span) => sum + (minutesOf(span) ?? 0), 0)

/** The spans of the `days` days up to `today`: how many, on how many days. */
export function spanPeriod(
  spans: Span[],
  days: number,
  today: string,
  startHour: number,
) {
  const from = addDays(today, 1 - days)
  const within = spans.filter((span) => {
    const day = dayOfSpan(span, startHour)
    return day >= from && day <= today
  })
  return {
    count: within.length,
    days: new Set(within.map((span) => dayOfSpan(span, startHour))).size,
    minutes: totalMinutes(within),
  }
}
