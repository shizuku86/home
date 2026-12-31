import { joinDateTime, dateValue } from '../sleep/moment-input'
import { sleepDayEnd, sleepDayStart } from '../sleep/sleep-day'
import type { SleepRecord } from '../sleep/sleep-types'
import type { WeightRecord } from '../weight/weight-types'
import type { RoutineDay, RoutineStep } from './routine-types'

/** A step of one morning, and when it was done. */
export interface StepState {
  step: RoutineStep
  /** ISO; undefined while not done. */
  doneAt?: string
}

/** What a morning is worked out from. */
export interface MorningRecords {
  steps: RoutineStep[]
  /** The first day whose morning and evening cover the phone (none: every). */
  coverFrom?: string
  days: RoutineDay[]
  sleeps: SleepRecord[]
  weights: WeightRecord[]
  dayStartHour: number
}

/** The morning `now` belongs to: the date its sleep day began on. */
export const morningOf = (now: Date, dayStartHour: number) =>
  dateValue(sleepDayStart(now, dayStartHour))

/** The first waking (not from a nap) within the sleep day of `day`. */
export function wokeOn(day: string, records: MorningRecords) {
  const start = joinDateTime(day, `${records.dayStartHour}:00`)
  if (!start) return undefined
  const from = start.getTime()
  const to = sleepDayEnd(start).getTime()
  return records.sleeps
    .filter((r) => !r.nap && r.wokeAt)
    .map((r) => r.wokeAt as string)
    .filter((at) => Date.parse(at) >= from && Date.parse(at) < to)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(0)
}

/**
 * Each step of the morning of `day`: おはよう and the weight are done when
 * the sleep and weight records say so; the others when checked.
 */
export function morningSteps(day: string, records: MorningRecords) {
  const checked = records.days.find((d) => d.day === day)?.done ?? {}
  return records.steps.map((step): StepState => {
    switch (step.kind) {
      case 'wake':
        return { step, doneAt: wokeOn(day, records) }
      case 'weight':
        return {
          step,
          doneAt: records.weights.find((w) => w.day === day)?.updatedAt,
        }
      default:
        return { step, doneAt: checked[step.id] }
    }
  })
}

/**
 * The おやすみ that ends the day of `day`: the last night's sleep (not a
 * nap) begun within its sleep day, after its first waking. Undefined
 * until then.
 */
export function sleptOn(day: string, records: MorningRecords) {
  const start = joinDateTime(day, `${records.dayStartHour}:00`)
  if (!start) return undefined
  const woke = wokeOn(day, records)
  const from = woke ? Date.parse(woke) : start.getTime()
  const to = sleepDayEnd(start).getTime()
  return records.sleeps
    .filter((r) => !r.nap && r.sleptAt)
    .map((r) => r.sleptAt as string)
    .filter((at) => Date.parse(at) >= from && Date.parse(at) < to)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1)
}
