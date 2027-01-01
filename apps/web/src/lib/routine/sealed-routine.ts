// The morning routine in encrypted storage: its steps (one item, of kind
// `routine`) and each morning's checked steps (one item a day, of kind
// `routineDay`), in the sleep records' audience, which only its owner
// reads.

import { createSealedDayChecks } from '../day-checks/sealed-day-checks'
import { createSealedSingleItem } from '../sealed-records/sealed-single-item'
import { RoutineTampered } from './routine-errors'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import { PRESET, morningPreset, withPresetSteps } from './morning-preset'
import { stepsOf } from './routine-steps'
import { ROUTINE_DAY_KIND, ROUTINE_KIND } from './routine-types'
import type { RoutinePlan, RoutineStep, RoutineStore } from './routine-types'
import { dayOf } from '../weight/weight-values'

import { textOf } from '../text/text'
import routineText from '../../text/routine.gen'

const say = textOf(routineText)
/** Kept with changed steps: every day is covered. */
const FIRST_DAY = '2026-12-29'

export interface SealedRoutineDeps {
  store: RoutineStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

export function createSealedRoutine(deps: SealedRoutineDeps) {
  const item = createSealedSingleItem({
    ...deps,
    kind: ROUTINE_KIND,
    valueOf: (stored): RoutinePlan | undefined => {
      const read = stepsOf(stored.steps)
      const coverFrom = dayOf(stored.coverFrom)
      const kept =
        read && stored.preset !== PRESET ? withPresetSteps(read) : read
      // Steps from before the mornings covered the phone have no screens
      // laid out: today's preset takes their place.
      if (kept && !coverFrom && !kept.some((step) => step.seconds))
        return { steps: morningPreset() }
      return kept && { steps: kept, ...(coverFrom && { coverFrom }) }
    },
    name: 'routine',
  })
  const mornings = createSealedDayChecks({
    ...deps,
    kind: ROUTINE_DAY_KIND,
    tampered: (message) => new RoutineTampered(message),
    refused: (message) => new RecordRefused(message),
  })

  /** The steps in order (the preset until the user changes them). */
  async function plan(): Promise<RoutinePlan> {
    return (await item.get()) ?? { steps: morningPreset() }
  }

  const steps = async (): Promise<RoutineStep[]> => (await plan()).steps

  /** Keeps the steps; refuses ones that cannot be kept. */
  async function saveSteps(next: unknown) {
    return (await savePlan({ steps: next })).steps
  }

  /**
   * Keeps what is given of the plan, the rest as it is.
   */
  async function savePlan(change: {
    steps?: unknown
    coverFrom?: string
  }): Promise<RoutinePlan> {
    const before = await plan()
    const kept = stepsOf(change.steps ?? before.steps)
    const coverFrom = dayOf(change.coverFrom ?? before.coverFrom ?? FIRST_DAY)
    if (!kept || !coverFrom)
      throw new RecordRefused(say('sealed-routine.record-refused'))
    const next: RoutinePlan = { steps: kept, coverFrom }
    await item.put({ ...next, preset: PRESET })
    return next
  }

  /** Every morning recorded, the newest first. */
  const days = () => mornings.days()

  /** Checks a step of a morning as done, or takes the check back. */
  const mark = (input: { day: string; stepId: string; done: boolean }) =>
    mornings.mark({ day: input.day, itemId: input.stepId, done: input.done })

  return { plan, savePlan, steps, saveSteps, days, mark }
}

export type SealedRoutine = ReturnType<typeof createSealedRoutine>
