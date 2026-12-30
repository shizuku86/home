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
  | { kind: 'check'; hour: number; mark: string; label: string }
  /** おやすみ. */
  | { kind: 'sleep'; hour: number }

/** The evening in order: to ask for more, add it here. */
export const eveningPlan = (): EveningTask[] => [
  {
    kind: 'check',
    hour: LIGHTS_HOUR,
    mark: 'evening:lights',
    label: say('lights'),
  },
  { kind: 'sleep', hour: BED_HOUR },
]

/** A sleep begun from this hour on is the night's. */
const NIGHT_FROM_HOUR = 18
/**
 * A sleep this long ends the evening. A shorter one (おやすみ and at once
 * おはよう) does not: おやすみ is asked again.
 */
const SLEPT_ENOUGH = 3 * HOUR

export interface EveningStage {
  kind: 'evening'
  day: string
  task: EveningTask
  /** When the phone is let go, done or not (ms). */
  until: number
}

/** Undefined while nothing is to be shown. */
export function eveningStage(
  records: MorningRecords,
  now: Date,
): EveningStage | undefined {
  const evening = eveningOf(now.getTime())
  const { day, until } = evening
  if (records.coverFrom && day < records.coverFrom) return undefined
  const slept = records.sleeps.some((r) => {
    if (r.nap || !r.sleptAt) return false
    const from = Date.parse(r.sleptAt)
    if (from < evening.at(NIGHT_FROM_HOUR)) return false
    return !r.wokeAt || Date.parse(r.wokeAt) - from >= SLEPT_ENOUGH
  })
  if (slept) return undefined
  const done = records.days.find((d) => d.day === day)?.done ?? {}
  const task = eveningPlan().find(
    (t) =>
      now.getTime() >= evening.at(t.hour) &&
      !(t.kind === 'check' && t.mark in done),
  )
  return task && { kind: 'evening', day, task, until }
}
