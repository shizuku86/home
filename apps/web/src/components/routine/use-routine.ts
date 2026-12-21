import { useHealthRecords } from '#/components/records/use-health-records'
import type { MorningRecords } from '#/lib/routine/routine-morning'
import type { SleepEngine } from '#/lib/sleep/sleep-types'

/** The sleep records a morning looks at: the latest 100 cover weeks. */
const SLEEPS_READ = 100

const pick = (engine: SleepEngine) => engine

async function load(engine: SleepEngine): Promise<MorningRecords> {
  const [steps, days, weights, settings, sleeps] = await Promise.all([
    engine.routine.steps(),
    engine.routine.days(),
    engine.weights.list(),
    engine.settings.get(),
    engine.sleeps.list({ limit: SLEEPS_READ, offset: 0 }),
  ])
  return { steps, days, weights, sleeps, dayStartHour: settings.dayStartHour }
}

/**
 * The morning routine of the records open now (its steps, the mornings,
 * and the sleep and weight records that do some steps), and the changes
 * to them.
 */
export function useRoutine() {
  const { data, ...rest } = useHealthRecords({ pick, load })
  return { records: data, ...rest }
}
