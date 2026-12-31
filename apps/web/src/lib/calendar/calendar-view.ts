import { addDays, addMonths, isDay, weekdayOf } from './calendar-days'

/** How the calendar is laid out. */
export const calendarViews = ['month', 'week', 'day', 'list'] as const
export type CalendarView = (typeof calendarViews)[number]

/** What the address keeps: left out, the view last used, and today. */
export interface CalendarSearch {
  view?: CalendarView
  day?: string
}

export const viewOf = (value: unknown): CalendarView | undefined =>
  calendarViews.find((view) => view === value)

export function calendarSearchOf(
  search: Record<string, unknown>,
): CalendarSearch {
  const view = viewOf(search.view)
  return {
    ...(view ? { view } : {}),
    ...(isDay(search.day) ? { day: search.day } : {}),
  }
}

const monthOf = (day: string) => `${day.slice(0, 7)}-01`

/** The days a view shows around `day`, in order. */
export function daysShown(view: CalendarView, day: string): string[] {
  const from = (first: string, count: number) =>
    Array.from({ length: count }, (_, i) => addDays(first, i))
  switch (view) {
    case 'month': {
      // Six weeks, from the Sunday on or before the 1st.
      const first = monthOf(day)
      return from(addDays(first, -weekdayOf(first)), 42)
    }
    case 'week':
      return from(addDays(day, -weekdayOf(day)), 7)
    case 'day':
      return [day]
    case 'list': {
      const first = monthOf(day)
      return from(first, 31).filter((d) => monthOf(d) === first)
    }
  }
}

/**
 * The day chosen after 前へ (-1) or 次へ (1): the same weekday a week
 * away, the next day, or in another month its 1st (today in today's).
 */
export function stepped(
  view: CalendarView,
  day: string,
  by: -1 | 1,
  today: string,
): string {
  if (view === 'week') return addDays(day, by * 7)
  if (view === 'day') return addDays(day, by)
  const month = addMonths(day, by)
  return month === monthOf(today) ? today : month
}
