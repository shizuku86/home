import { useCallback, useEffect } from 'react'

import { onRoutineChanged, routineChanged } from '#/lib/routine/routine-changed'
import { useHealthRecords } from '#/components/records/use-health-records'
import type { MorningRecords } from '#/lib/routine/routine-morning'
import type { SleepEngine } from '#/lib/sleep/sleep-types'

/** The sleep records a morning looks at: the latest 100 cover weeks. */
const SLEEPS_READ = 100

const pick = (engine: SleepEngine) => engine

async function load(engine: SleepEngine): Promise<MorningRecords> {
  const [plan, days, weights, settings, sleeps] = await Promise.all([
    engine.routine.plan(),
    engine.routine.days(),
    engine.weights.list(),
    engine.settings.get(),
    engine.sleeps.list({ limit: SLEEPS_READ, offset: 0 }),
  ])
  return { ...plan, days, weights, sleeps, dayStartHour: settings.dayStartHour }
}

/**
 * The morning routine of the records open now (its steps, the mornings,
 * and the sleep and weight records that do some steps), and the changes
 * to them.
 */
export function useRoutine() {
  const { data, reload, ...rest } = useHealthRecords({ pick, load })
  // The morning's covering screen and the page under it each read these
  // records: a change in one is read again in the other.
  const readAgain = useCallback(() => void reload(), [reload])
  useEffect(() => onRoutineChanged(readAgain), [readAgain])
  /** After a change here that the other parts of the page show too. */
  const tellOthers = useCallback(() => routineChanged(readAgain), [readAgain])
  return { records: data, reload, tellOthers, ...rest }
}
