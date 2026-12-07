import { SleepTampered } from './sleep-tampered'
import { timeOf } from './sleep-times'
import type { StoredSleep } from './sleep-types'

/** One stored record, refused when it is not one this page wrote. */
export function parseStoredSleep(json: string): StoredSleep {
  const value = JSON.parse(json) as Partial<StoredSleep>
  const sleptAt = timeOf(value.sleptAt ?? null)
  const wokeAt = timeOf(value.wokeAt ?? null)
  if (
    value.schema !== 1 ||
    sleptAt === undefined ||
    wokeAt === undefined ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new SleepTampered('a stored sleep record is not readable')
  return {
    schema: 1,
    sleptAt,
    wokeAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
