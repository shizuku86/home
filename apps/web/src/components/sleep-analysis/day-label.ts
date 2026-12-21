import { clockText } from '#/lib/sleep/nights'

import { textOf } from '#/lib/text/text'
import { weekdayNames } from '#/lib/text/weekday-names'
import sleepAnalysisText from '#/text/sleep-analysis.gen'

const say = textOf(sleepAnalysisText)
const weekdays = weekdayNames

/** A sleep day as the analysis names it: `12/7（日）`. */
export function dayLabel(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return say('day-label.message', {
    m,
    d,
    value: weekdays()[new Date(y, m - 1, d).getDay()],
  })
}

/** A moment's time of day: `23:40`. */
export function clockOf(date: Date) {
  return clockText(date.getHours() * 60 + date.getMinutes())
}
