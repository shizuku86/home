// The morning routine in encrypted storage: its steps (one item, of kind
// `routine`) and each morning's checked steps (one item a day, of kind
// `routineDay`), in the sleep records' audience, which only its owner
// reads.

import { createSealedDayChecks } from '../day-checks/sealed-day-checks'
import { createSealedSingleItem } from '../sealed-records/sealed-single-item'
import { RoutineTampered } from './routine-errors'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import { defaultSteps, stepsOf } from './routine-steps'
import { ROUTINE_DAY_KIND, ROUTINE_KIND } from './routine-types'
import type { RoutineStep, RoutineStore } from './routine-types'

import { textOf } from '../text/text'
import routineText from '../../text/routine.gen'

const say = textOf(routineText)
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
    valueOf: (stored) => {
      const kept = stepsOf(stored.steps)
      return kept && { steps: kept }
    },
    name: 'routine',
  })
  const mornings = createSealedDayChecks({
    ...deps,
    kind: ROUTINE_DAY_KIND,
    tampered: (message) => new RoutineTampered(message),
    refused: (message) => new RecordRefused(message),
  })

  /** The steps in order: the defaults until the user changes them. */
  async function steps(): Promise<RoutineStep[]> {
    return (await item.get())?.steps ?? defaultSteps.map((s) => ({ ...s }))
  }

  /** Keeps the steps; refuses ones that cannot be kept. */
  async function saveSteps(next: unknown) {
    const kept = stepsOf(next)
    if (!kept) throw new RecordRefused(say('sealed-routine.record-refused'))
    await item.put({ steps: kept })
    return kept
  }

  /** Every morning recorded, the newest first. */
  const days = () => mornings.days()

  /** Checks a step of a morning as done, or takes the check back. */
  const mark = (input: { day: string; stepId: string; done: boolean }) =>
    mornings.mark({ day: input.day, itemId: input.stepId, done: input.done })

  return { steps, saveSteps, days, mark }
}

export type SealedRoutine = ReturnType<typeof createSealedRoutine>
