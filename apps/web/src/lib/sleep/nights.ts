import { dateValue } from './moment-input'
import { sleepDayStart } from './sleep-day'
import type { SleepInput } from './sleep-types'

import { textOf } from '../text/text'
import sleepText from '../../text/sleep.gen'

const say = textOf(sleepText)
export interface Night {
  /** The sleep day the night ends in, as `2026-12-03`. */
  day: string
  sleptAt: Date
  wokeAt: Date
  hours: number
  /** A nap: shown apart, not counted in the night's averages. */
  nap: boolean
}

/** Sleeps with both times, each counted on the day it ended. */
export function nightsOf(records: SleepInput[], dayStartHour: number) {
  const nights: Night[] = []
  for (const record of records) {
    if (!record.sleptAt || !record.wokeAt) continue
    const sleptAt = new Date(record.sleptAt),
      wokeAt = new Date(record.wokeAt)
    const hours = (wokeAt.getTime() - sleptAt.getTime()) / 3_600_000
    if (!(hours > 0 && hours < 24)) continue
    nights.push({
      day: dateValue(sleepDayStart(wokeAt, dayStartHour)),
      sleptAt,
      wokeAt,
      hours,
      nap: record.nap === true,
    })
  }
  return nights
}

/**
 * The average clock time of `times`, in minutes after midnight, around
 * the clock: 23:00 and 01:00 average to 00:00, 11:30 and 12:30 to 12:00.
 */
export function averageClock(times: Date[]) {
  if (!times.length) return undefined
  // The mean of the times as angles on a 24-hour dial.
  let x = 0,
    y = 0
  for (const t of times) {
    const angle = ((t.getHours() * 60 + t.getMinutes()) / 1440) * 2 * Math.PI
    x += Math.cos(angle)
    y += Math.sin(angle)
  }
  const angle = Math.atan2(y, x)
  return (Math.round((angle / (2 * Math.PI)) * 1440) + 1440) % 1440
}

/** `7:05`: minutes after midnight as a clock time. */
export function clockText(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

/** `7時間05分`. */
export function hoursText(hours: number) {
  const total = Math.round(hours * 60)
  return say('nights.message', {
    floor: Math.floor(total / 60),
    padStart: String(total % 60).padStart(2, '0'),
  })
}
