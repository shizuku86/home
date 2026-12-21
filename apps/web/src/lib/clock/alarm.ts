import { textOf } from '../text/text'
import clockText from '../../text/clock.gen'

const say = textOf(clockText)

/**
 * An alarm as plain values, and when it rings. Its time is read on each
 * device's own wall clock: a phone abroad rings at that place's 7:00.
 * Repeating, it rings on the chosen days of the week (0 = Sunday); with
 * no days, once, on `date`.
 */
export interface Alarm {
  id: string
  /** `07:30` */
  time: string
  days: number[]
  /** `2026-12-13`: the day a one-time alarm rings. */
  date: string | null
  name: string
  sound: ChimeSound
  snoozeMinutes: number
  on: boolean
  /** When it was made or last changed (ms): nothing earlier rings. */
  since: number
}

export const chimeSounds = ['bell', 'beep', 'soft'] as const
export type ChimeSound = (typeof chimeSounds)[number]
export const chimeSoundLabels: Record<ChimeSound, string> = {
  get bell() {
    return say('alarm.bell')
  },
  get beep() {
    return say('alarm.beep')
  },
  get soft() {
    return say('alarm.soft')
  },
}

const pad = (n: number) => String(n).padStart(2, '0')

export const dateKey = (at: Date) =>
  `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`

/**
 * The moment of `time` on the day of `day`, on this device's clock. A time
 * a change to summer time skips becomes the moment after it; one it
 * repeats is the first (as `Date` reads them).
 */
export function atTime(day: Date, time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    hours,
    minutes,
  )
}

/** The date a one-time alarm set now rings: today, or tomorrow once past. */
export function nextDate(time: string, now: Date) {
  const today = atTime(now, time)
  if (today.getTime() > now.getTime()) return dateKey(now)
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  return dateKey(tomorrow)
}

/** The moments it rings on the days from `from` (back) to `to`. */
function ringsBetween(alarm: Alarm, from: Date, to: Date) {
  const found: number[] = []
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  while (day.getTime() <= to.getTime()) {
    const repeats = alarm.days.length > 0
    if (
      repeats ? alarm.days.includes(day.getDay()) : alarm.date === dateKey(day)
    ) {
      const at = atTime(day, alarm.time).getTime()
      if (at >= from.getTime() && at <= to.getTime()) found.push(at)
    }
    day.setDate(day.getDate() + 1)
  }
  return found
}

/**
 * The last time it was to ring, at or before `now` and not before it was
 * made or changed; undefined if none (a repeating one: in the last two
 * days).
 */
export function lastRing(alarm: Alarm, now: number) {
  if (!alarm.on) return undefined
  // Once: its own date, however long ago, so a page closed for days still
  // finds it (and tells it as missed).
  if (alarm.days.length === 0) {
    if (!alarm.date) return undefined
    const [y, m, d] = alarm.date.split('-').map(Number)
    const at = atTime(new Date(y, m - 1, d), alarm.time).getTime()
    return at <= now && at >= alarm.since ? at : undefined
  }
  const from = Math.max(alarm.since, now - 2 * 86_400_000)
  return ringsBetween(alarm, new Date(from), new Date(now)).at(-1)
}

/** The next time it rings after `now`; undefined if it will not. */
export function nextRing(alarm: Alarm, now: number) {
  if (!alarm.on) return undefined
  return ringsBetween(
    alarm,
    new Date(now + 1),
    new Date(now + 8 * 86_400_000),
  )[0]
}
