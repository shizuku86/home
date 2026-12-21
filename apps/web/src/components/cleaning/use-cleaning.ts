import { useHealthRecords } from '#/components/records/use-health-records'
import type { SealedCleaning } from '#/lib/cleaning/sealed-cleaning'
import type { SleepEngine } from '#/lib/sleep/sleep-types'

const pick = (engine: SleepEngine) => engine.cleaning

async function load(cleaning: SealedCleaning) {
  const [chores, days] = await Promise.all([cleaning.chores(), cleaning.days()])
  return { chores, days }
}

/** The cleaning of the records open now (its chores and days), and the changes to them. */
export function useCleaning() {
  const { data, ...rest } = useHealthRecords({ pick, load })
  return { records: data, ...rest }
}
