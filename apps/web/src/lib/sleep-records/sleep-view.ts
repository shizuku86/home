import { isoOf } from '../sealed-records/record-times'
import type { SleepView, StoredSleep } from './sleep-types'

/** A record as the API answers it. */
export function sleepViewOf(id: string, record: StoredSleep): SleepView {
  return {
    id,
    sleptAt: record.sleptAt,
    wokeAt: record.wokeAt,
    nap: record.nap === true,
    createdAt: isoOf(record.createdAt),
    updatedAt: isoOf(record.updatedAt),
  }
}
