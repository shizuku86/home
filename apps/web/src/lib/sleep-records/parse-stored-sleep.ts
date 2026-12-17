import { SleepTampered } from './sleep-tampered'
import { timeOf } from './sleep-times'
import type { StoredSleep } from './sleep-types'

/** One stored record, refused when it is not one this page wrote. */
export function parseStoredSleep(json: string): StoredSleep {
  const value = JSON.parse(json) as Partial<
    Omit<StoredSleep, 'nap'> & { nap: unknown }
  >
  const sleptAt = timeOf(value.sleptAt ?? null)
  const wokeAt = timeOf(value.wokeAt ?? null)
  if (
    value.schema !== 1 ||
    sleptAt === undefined ||
    wokeAt === undefined ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number' ||
    (value.nap !== undefined && value.nap !== true)
  )
    throw new SleepTampered('a stored sleep record is not readable')
  return {
    schema: 1,
    sleptAt,
    wokeAt,
    ...(value.nap === true ? { nap: true as const } : {}),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
