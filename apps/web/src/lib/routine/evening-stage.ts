// The covered evening (docs/evening.md): what is to be done at which hour,
// one thing at a time, until おやすみ. Worked out from the records alone, as
// the morning is (morning-screens.ts).

import {
  BED_HOUR,
  LIGHTS_HOUR,
  eveningOf,
} from '../../../../shared/evening-hours'
import type { MorningRecords } from './routine-morning'

import { textOf } from '../text/text'
import eveningText from '../../text/evening.gen'

const say = textOf(eveningText)
const HOUR = 3_600_000

/** One thing of the evening, asked from its hour (in Japan) on. */
export type EveningTask =
  /** Checked as done; kept with the day's steps under `mark`. */
  | {
      kind: 'check'
      hour: number
      mark: string
      label: string
      /** Said under it. */
      note?: string
      /** Needs another app: until おやすみ's hour they can be used. */
      apps?: boolean
    }
  /** おやすみ. */
  | { kind: 'sleep'; hour: number }

/** One to do from 22:00 on. */
const check = (id: string, label: string) => ({
  kind: 'check' as const,
  hour: LIGHTS_HOUR,
  mark: `evening:${id}`,
  label,
})

/** The evening in order: to ask for more, add it here. */
export const eveningPlan = (): EveningTask[] => [
  check('lights', say('lights')),
  check('teeth', say('teeth')),
  check('rice', say('rice')),
  check('cooker', say('cooker')),
  check('stretch', say('stretch')),
  // Last, so letting the other apps go for it is no way around the rest.
  { ...check('alarm', say('alarm')), note: say('alarm.note'), apps: true },
  { kind: 'sleep', hour: BED_HOUR },
]

/**
 * A sleep begun from this hour on is the night's, and the evening can be
 * begun early from it on.
 */
export const NIGHT_FROM_HOUR = 18
/**
 * A sleep this long ends the evening. A shorter one (おやすみ and at once
 * おはよう) does not: おやすみ is asked again.
 */
const SLEPT_ENOUGH = 3 * HOUR

export interface EveningStage {
  kind: 'evening'
  day: string
  task: EveningTask
  /** Which of the things to check it is (from 0), and how many there are. */
  index: number
  count: number
  /** When the phone is let go, done or not (ms). */
  until: number
  /** Whether the other apps are held meanwhile. */
  held: boolean
}

/** The evening `now` is in or comes to, as recorded; undefined: not used. */
function readEvening(records: MorningRecords, now: Date) {
  const evening = eveningOf(now.getTime())
  if (records.coverFrom && evening.day < records.coverFrom) return undefined
  const night = records.sleeps.find((r) => {
    if (r.nap || !r.sleptAt) return false
    const from = Date.parse(r.sleptAt)
    if (from < evening.at(NIGHT_FROM_HOUR)) return false
    return !r.wokeAt || Date.parse(r.wokeAt) - from >= SLEPT_ENOUGH
  })
  const plan = eveningPlan()
  return {
    evening,
    night,
    plan,
    checks: plan.filter((t) => t.kind === 'check'),
    done: records.days.find((d) => d.day === evening.day)?.done ?? {},
  }
}

/**
 * Undefined while nothing is to be shown. With `early`, what is next
 * before its hour has come too: begun by choice, it can be left.
 */
export function eveningStage(
  records: MorningRecords,
  now: Date,
  early = false,
): EveningStage | undefined {
  const read = readEvening(records, now)
  if (!read || read.night) return undefined
  const { evening, plan, checks, done } = read
  const { day, until } = evening
  if (early && now.getTime() < evening.at(NIGHT_FROM_HOUR)) return undefined
  const task = plan.find(
    (t) =>
      (early || now.getTime() >= evening.at(t.hour)) &&
      !(t.kind === 'check' && t.mark in done),
  )
  if (!task) return undefined
  return {
    kind: 'evening',
    day,
    task,
    index: plan.indexOf(task),
    count: checks.length,
    until,
    held: !(
      task.kind === 'check' &&
      task.apps &&
      now.getTime() < evening.at(BED_HOUR)
    ),
  }
}

/**
 * Until when (ms) an hour of the evening told to the iOS app holds
 * nothing: what it asks is done already, or needs another app. Null: it
 * holds.
 */
export function eveningFree(records: MorningRecords, now: Date) {
  const read = readEvening(records, now)
  if (!read) return eveningOf(now.getTime()).until
  const { evening, night, checks, done } = read
  // Asleep still: the night's own shield holds.
  if (night) return night.wokeAt ? evening.until : null
  // A minute short of the hour: the device's clock may be a little behind.
  const bed = evening.at(BED_HOUR) - 60_000
  const left = checks.some((t) => !t.apps && !(t.mark in done))
  return left || now.getTime() >= bed ? null : bed
}

/** How far the evening's checks have come; undefined: not used. */
export function eveningProgress(records: MorningRecords, now: Date) {
  const read = readEvening(records, now)
  if (!read) return undefined
  const { evening, night, checks, done } = read
  const times = checks.flatMap((t) => (t.mark in done ? [done[t.mark]] : []))
  return {
    day: evening.day,
    done: times.length,
    count: checks.length,
    /** When the last of them was done, once all are. */
    doneAt: times.length === checks.length ? times.sort().at(-1) : undefined,
    /** Whether they can be begun now, before their hour too. */
    open: !night && now.getTime() >= evening.at(NIGHT_FROM_HOUR),
  }
}
