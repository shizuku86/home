import type { DayChecks } from '../day-checks/day-checks-types'
import type { SealedStore } from '../sealed-records/sealed-store'

/** The kind of the cleaning's chores in encrypted storage (one item). */
export const CLEANING_KIND = 14
/** The kind of a day's record of the chores done (one per day). */
export const CLEANING_DAY_KIND = 15

/** A chore checked on the days it is done. */
export interface Chore {
  id: string
  label: string
}

/** A day as the page shows it: the chores done, by chore ID. */
export type CleaningDay = DayChecks

/** The parts of the encrypted store the cleaning uses. */
export type CleaningStore = SealedStore<
  typeof CLEANING_KIND | typeof CLEANING_DAY_KIND
>
