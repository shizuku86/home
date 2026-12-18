// The morning routine in encrypted storage: its steps (one item, of kind
// `routine`) and each morning's checked steps (one item a day, of kind
// `routineDay`), in the sleep records' audience, which only its owner
// reads.

import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { createSealedSingleItem } from '../sealed-records/sealed-single-item'
import { dayOf } from '../weight/weight-values'
import { RoutineDayEntries } from './routine-day-entries'
import { RoutineRefused } from './routine-errors'
import { defaultSteps, stepsOf } from './routine-steps'
import { ROUTINE_KIND } from './routine-types'
import type {
  RoutineDay,
  RoutineStep,
  RoutineStore,
  StoredRoutineDay,
} from './routine-types'

export interface SealedRoutineDeps {
  store: RoutineStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

const dayOfStored = (id: string, d: StoredRoutineDay): RoutineDay => ({
  id,
  day: d.day,
  done: Object.fromEntries(
    Object.entries(d.done).map(([step, at]) => [step, isoOf(at)]),
  ),
})

export function createSealedRoutine(deps: SealedRoutineDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const item = createSealedSingleItem({
    ...deps,
    kind: ROUTINE_KIND,
    valueOf: (stored) => {
      const kept = stepsOf(stored.steps)
      return kept && { steps: kept }
    },
    name: 'routine',
  })
  const entries = new RoutineDayEntries(deps.store, deps.audienceId)

  /** The steps in order: the defaults until the user changes them. */
  async function steps(): Promise<RoutineStep[]> {
    return (await item.get())?.steps ?? defaultSteps.map((s) => ({ ...s }))
  }

  /** Keeps the steps; refuses ones that cannot be kept. */
  async function saveSteps(next: unknown) {
    const kept = stepsOf(next)
    if (!kept)
      throw new RoutineRefused(
        '手順を保存できませんでした。名前と動画の URL を確かめてください。',
      )
    await item.put({ steps: kept })
    return kept
  }

  /** Every morning recorded, the newest first. */
  async function days(): Promise<RoutineDay[]> {
    await entries.refresh()
    return entries.sorted().map(([id, e]) => dayOfStored(id, e.value))
  }

  /** Checks a step of a morning as done, or takes the check back. */
  async function mark(input: {
    day: string
    stepId: string
    done: boolean
  }): Promise<void> {
    const day = dayOf(input.day)
    if (day === undefined) throw new RoutineRefused('日付が読めません。')
    await entries.refresh()
    return entries.change(() => {
      const at = now()
      const found = entries.onDay(day)
      const before = found?.[1].value.done ?? {}
      if (input.done === input.stepId in before)
        return { changes: [], result: () => undefined }
      const done = { ...before }
      if (input.done) done[input.stepId] = at
      else delete done[input.stepId]
      if (!found) {
        const next: StoredRoutineDay = {
          schema: 1,
          day,
          done,
          createdAt: at,
          updatedAt: at,
        }
        return {
          changes: [entries.write(newId(), 0n, next)],
          result: () => undefined,
        }
      }
      const [id, entry] = found
      const next: StoredRoutineDay = {
        ...entry.value,
        done,
        updatedAt: nextUpdated(at, entry.value.updatedAt),
      }
      return {
        changes: [entries.write(id, entry.version, next)],
        result: () => undefined,
      }
    })
  }

  return { steps, saveSteps, days, mark }
}

export type SealedRoutine = ReturnType<typeof createSealedRoutine>
