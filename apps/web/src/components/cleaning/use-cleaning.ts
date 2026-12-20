import { useHealthRecords } from '#/components/records/use-health-records'
import { CleaningRefused } from '#/lib/cleaning/cleaning-errors'
import type { SealedCleaning } from '#/lib/cleaning/sealed-cleaning'
import type { SleepEngine } from '#/lib/sleep/sleep-types'

const pick = (engine: SleepEngine) => engine.cleaning

async function load(cleaning: SealedCleaning) {
  const [chores, days] = await Promise.all([cleaning.chores(), cleaning.days()])
  return { chores, days }
}

const refusal = (cause: unknown) =>
  cause instanceof CleaningRefused ? cause.message : undefined

/** The cleaning of the records open now (its chores and days), and the changes to them. */
export function useCleaning() {
  const { data, ...rest } = useHealthRecords({ pick, load, refusal })
  return { records: data, ...rest }
}
