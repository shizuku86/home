import { useHealthRecords } from '#/components/records/use-health-records'
import { RoutineRefused } from '#/lib/routine/routine-errors'
import type { MorningRecords } from '#/lib/routine/routine-morning'
import {
  defaultSleepSettings,
  settingsValueOf,
} from '#/lib/sealed-sleep-settings'
import type { SleepEngine, SleepRecord } from '#/lib/sleep/sleep-types'
import { WeightRefused } from '#/lib/weight/weight-errors'

/** The sleep records a morning looks at: the latest 100 cover weeks. */
const SLEEPS_READ = 100

const pick = (engine: SleepEngine) => engine

async function load(engine: SleepEngine): Promise<MorningRecords> {
  const [steps, days, weights, settings, sleeps] = await Promise.all([
    engine.routine.steps(),
    engine.routine.days(),
    engine.weights.list(),
    engine.settings('GET'),
    engine.request('GET', `?limit=${SLEEPS_READ}`),
  ])
  if (settings.status >= 300 || sleeps.status >= 300)
    throw new Error('the sleep records could not be read')
  return {
    steps,
    days,
    weights,
    sleeps: Array.isArray(sleeps.json) ? (sleeps.json as SleepRecord[]) : [],
    dayStartHour: (settingsValueOf(settings.json) ?? defaultSleepSettings)
      .dayStartHour,
  }
}

const refusal = (cause: unknown) =>
  cause instanceof RoutineRefused || cause instanceof WeightRefused
    ? cause.message
    : undefined

/**
 * The morning routine of the records open now (its steps, the mornings,
 * and the sleep and weight records that do some steps), and the changes
 * to them.
 */
export function useRoutine() {
  const { data, ...rest } = useHealthRecords({ pick, load, refusal })
  return { records: data, ...rest }
}
