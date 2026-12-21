import { useHealthRecords } from '#/components/records/use-health-records'
import type { SleepEngine } from '#/lib/sleep/sleep-types'
import type { SealedWeights } from '#/lib/weight/sealed-weights'

const pick = (engine: SleepEngine) => engine.weights
const load = (weights: SealedWeights) => weights.list()

/** The weight records of the records open now, and the changes to them. */
export function useWeights() {
  const { data, ...rest } = useHealthRecords({ pick, load })
  return { records: data, ...rest }
}
