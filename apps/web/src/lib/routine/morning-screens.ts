// The covered morning (docs/morning.md): from おはよう, the routine's steps
// a screen at a time, each taking at least its seconds, until the last is
// done. What is shown is worked out from the records alone, so closing the
// app or going on with another device neither skips nor repeats a screen.

import { dateValue, joinDateTime } from '../sleep/moment-input'
import { sleepDayEnd, sleepDayStart } from '../sleep/sleep-day'
import { eveningFree, eveningStage } from './evening-stage'
import { morningSteps, wokeOn } from './routine-morning'
import type { MorningRecords, StepState } from './routine-morning'
import type { RoutineStep } from './routine-types'

const HOUR = 3_600_000

/** A morning left unfinished lets the phone go this long after おはよう. */
export const MORNING_LASTS = 3 * HOUR
/** Without an おやすみ, おはよう is asked until this hour. */
const ASKED_UNTIL_HOUR = 12
/** An おやすみ is waited on for this long, as the app's night shield is. */
const NIGHT_LASTS = 12 * HOUR
/** Woken this shortly before the day began: that morning is not asked. */
const EARLY = 3 * HOUR

/** The mark of a finished morning among its done steps (no step's ID). */
export const FINISHED = 'morning:done'
/** The mark of a screen left behind, by its first step. */
export const leftMark = (stepId: string) => `screen:${stepId}`

export interface MorningScreen {
  steps: RoutineStep[]
  /** The least it takes. */
  seconds: number
}

/** The screens of the steps; おはよう is a screen of its own, before them. */
export function screensOf(steps: readonly RoutineStep[]): MorningScreen[] {
  const screens: MorningScreen[] = []
  for (const step of steps) {
    if (step.kind === 'wake') continue
    const last = screens.at(-1)
    if (step.together && last) last.steps.push(step)
    else screens.push({ steps: [step], seconds: step.seconds ?? 0 })
  }
  return screens
}

/** What the morning shows now. */
export type MorningStage =
  | { kind: 'wake'; day: string; until: number }
  | {
      kind: 'screen'
      day: string
      /** Which screen, from 0, of how many. */
      index: number
      count: number
      steps: StepState[]
      seconds: number
      /** When the one before was left (おはよう for the first), ms. */
      openedAt: number
      /** The mark that leaves it. */
      leaves: string
      /** When the phone is let go, finished or not (ms). */
      until: number
    }

/** Undefined while nothing is to be shown. */
export function morningStage(
  records: MorningRecords,
  now: Date,
): MorningStage | undefined {
  const start = sleepDayStart(now, records.dayStartHour)
  const day = dateValue(start)
  if (records.coverFrom && day < records.coverFrom) return undefined
  const at = now.getTime()
  const woke = wokeOn(day, records)
  if (!woke) {
    const until = askedUntil(records, start)
    return until !== undefined && at < until
      ? { kind: 'wake', day, until }
      : undefined
  }
  const wokeAt = Date.parse(woke)
  const until = wokeAt + MORNING_LASTS
  if (at >= until) return undefined
  const done = records.days.find((d) => d.day === day)?.done ?? {}
  if (FINISHED in done) return undefined
  const screens = screensOf(records.steps)
  const index = screens.findIndex((s) => !(leftMark(s.steps[0].id) in done))
  if (index < 0) return undefined
  const { steps, seconds } = screens[index]
  const ids = new Set(steps.map((s) => s.id))
  const before = index > 0 && done[leftMark(screens[index - 1].steps[0].id)]
  return {
    kind: 'screen',
    day,
    index,
    count: screens.length,
    steps: morningSteps(day, records).filter((s) => ids.has(s.step.id)),
    seconds,
    openedAt: Math.max(wokeAt, before ? Date.parse(before) : 0),
    leaves:
      index === screens.length - 1
        ? FINISHED
        : leftMark(screens[index].steps[0].id),
    until,
  }
}

/** Until when おはよう is asked on the day begun at `start`. */
function askedUntil(records: MorningRecords, start: Date) {
  const from = start.getTime()
  const wokeEarly = records.sleeps.some((r) => {
    if (r.nap || !r.wokeAt) return false
    const woke = Date.parse(r.wokeAt)
    return woke < from && woke >= from - EARLY
  })
  if (wokeEarly) return undefined
  const noon = new Date(start)
  noon.setHours(ASKED_UNTIL_HOUR, 0, 0, 0)
  // A night still open is waited on past noon.
  const slept = records.sleeps
    .filter((r) => !r.nap && r.sleptAt && !r.wokeAt)
    .map((r) => Date.parse(r.sleptAt as string) + NIGHT_LASTS)
  return Math.max(noon.getTime(), ...slept)
}

/** The seconds a screen still takes at `now`. */
export const secondsLeft = (
  stage: { openedAt: number; seconds: number },
  now: number,
) =>
  Math.min(
    stage.seconds,
    Math.max(0, Math.ceil((stage.openedAt - now) / 1000 + stage.seconds)),
  )

/** The day whose morning is the next to come. */
export const nextMorning = (now: Date, dayStartHour: number) =>
  dateValue(sleepDayEnd(sleepDayStart(now, dayStartHour)))

/** What the iOS app shields itself by (`morning_changed`), ms. */
export interface AppMorning {
  /**
   * Shielded until then; null while it is not. While おはよう is asked too:
   * the other apps are not a way around pressing it.
   */
  until: number | null
  /** The evening's (evening-stage.ts), not the morning's. */
  evening: boolean
  /** An hour of the evening told before then holds nothing. */
  free: number | null
  /** An おはよう from then on, pressed on any device, starts a morning. */
  from: number | null
}

export function appMorning(records: MorningRecords, now: Date): AppMorning {
  const evening = eveningStage(records, now)
  const until =
    evening && !evening.held
      ? null
      : ((evening ?? morningStage(records, now))?.until ?? null)
  const today = dateValue(sleepDayStart(now, records.dayStartHour))
  const waiting =
    !wokeOn(today, records) && !(records.coverFrom && today < records.coverFrom)
  const next = nextMorning(now, records.dayStartHour)
  const day = waiting
    ? today
    : records.coverFrom && next < records.coverFrom
      ? records.coverFrom
      : next
  return {
    until,
    evening: !!evening?.held,
    free: eveningFree(records, now),
    from: joinDateTime(day, `${records.dayStartHour}:00`)?.getTime() ?? null,
  }
}
