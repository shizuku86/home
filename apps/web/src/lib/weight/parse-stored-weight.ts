import { WeightTampered } from './weight-errors'
import type { StoredWeight } from './weight-types'
import { dayOf, kgOf } from './weight-values'

/** One stored record, refused when it is not one this page wrote. */
export function parseStoredWeight(json: string): StoredWeight {
  const value = JSON.parse(json) as Partial<Record<keyof StoredWeight, unknown>>
  const day = dayOf(value.day)
  const kg = kgOf(value.kg)
  if (
    value.schema !== 1 ||
    day === undefined ||
    kg === undefined ||
    typeof value.kg !== 'number' ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new WeightTampered('a stored weight record is not readable')
  return {
    schema: 1,
    day,
    kg,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
