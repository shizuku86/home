import { textOf } from '../text/text'
import { weekdayNamesFromMonday } from '../text/weekday-names'
import nightSettingsText from '../../text/night-settings.gen'

const say = textOf(nightSettingsText)

// The night restriction's settings (docs/windows-app-design.md 9), as the
// site saves them and hands them to the Windows app: each day's bedtime
// and wake time (Monday first; a day without times has no night), the
// grace before the restriction starts, and the emergency unlock. The
// checks are the app's (`Settings::check` in crates/restriction), so the
// form says what is wrong before the app refuses.

export interface NightTimes {
  /** `HH:MM`, the PC's local time. */
  bed: string
  wake: string
}

export interface NightSettings {
  days: (NightTimes | null)[]
  graceMinutes: number
  waitMinutes: number
  unlockMinutes: number
  phrase: string
}

export const nightLimits = {
  grace: { min: 0, max: 120 },
  wait: { min: 1, max: 60 },
  unlock: { min: 1, max: 120 },
  phrase: { min: 10, max: 200 },
} as const

/** The day names, Monday first. */
export const dayNames = weekdayNamesFromMonday

/** The days of the week, with one day's replaced. */
export function withDay<T>(days: readonly T[], index: number, day: T): T[] {
  return days.map((old, at) => (at === index ? day : old))
}

/** Until saved: no night on any day, the rules' defaults otherwise. */
export const defaultNightSettings: NightSettings = {
  days: Array<null>(7).fill(null),
  graceMinutes: 15,
  waitMinutes: 5,
  unlockMinutes: 15,
  get phrase() {
    return say('night-settings.phrase')
  },
}

const day = 24 * 60
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/

/** Minutes after noon, 0 to a day. */
function fromNoon(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return (((hours * 60 + minutes - 12 * 60) % day) + day) % day
}

/** Minutes from noon of the evening to the bedtime and to the wake time. */
function offsets(times: NightTimes) {
  const bed = fromNoon(times.bed)
  const wake = fromNoon(times.wake)
  return { bed, wake: wake > bed ? wake : wake + day }
}

function phraseLength(phrase: string) {
  return [...phrase.trim()].length
}

function inRange(value: number, range: { min: number; max: number }) {
  return Number.isInteger(value) && value >= range.min && value <= range.max
}

/** What is wrong with `settings`, in words; undefined when they can be used. */
export function nightSettingsProblem(settings: NightSettings) {
  if (!inRange(settings.graceMinutes, nightLimits.grace))
    return say('night-settings.message', {
      min: nightLimits.grace.min,
      max: nightLimits.grace.max,
    })
  if (!inRange(settings.waitMinutes, nightLimits.wait))
    return say('night-settings.message-2', {
      min: nightLimits.wait.min,
      max: nightLimits.wait.max,
    })
  if (!inRange(settings.unlockMinutes, nightLimits.unlock))
    return say('night-settings.message-3', {
      min: nightLimits.unlock.min,
      max: nightLimits.unlock.max,
    })
  const length = phraseLength(settings.phrase)
  if (length < nightLimits.phrase.min || length > nightLimits.phrase.max)
    return say('night-settings.message-4', {
      min: nightLimits.phrase.min,
      max: nightLimits.phrase.max,
    })
  for (const [index, times] of settings.days.entries()) {
    if (!times) continue
    const { bed, wake } = offsets(times)
    if (bed + settings.graceMinutes >= wake)
      return say('night-settings.message-5', { value: dayNames()[index] })
  }
  return undefined
}

function timesOf(value: unknown): NightTimes | null | undefined {
  if (value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) return undefined
  const { bed, wake } = value as Record<string, unknown>
  if (
    typeof bed !== 'string' ||
    typeof wake !== 'string' ||
    !timePattern.test(bed) ||
    !timePattern.test(wake)
  )
    return undefined
  return { bed, wake }
}

/** Settings in the stored shape that can be used; undefined otherwise. */
export function nightSettingsOf(value: unknown): NightSettings | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined
  const given = value as Record<string, unknown>
  if (!Array.isArray(given.days) || given.days.length !== 7) return undefined
  const days = given.days.map(timesOf)
  const { graceMinutes, waitMinutes, unlockMinutes, phrase } = given
  if (
    days.some((times) => times === undefined) ||
    typeof graceMinutes !== 'number' ||
    typeof waitMinutes !== 'number' ||
    typeof unlockMinutes !== 'number' ||
    typeof phrase !== 'string'
  )
    return undefined
  const settings: NightSettings = {
    days: days as (NightTimes | null)[],
    graceMinutes,
    waitMinutes,
    unlockMinutes,
    phrase,
  }
  return nightSettingsProblem(settings) ? undefined : settings
}
