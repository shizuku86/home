import { dayOf } from '../weight/weight-values'
import type { StoredDayChecks } from './day-checks-types'

const doneOf = (value: unknown) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined
  const done: Record<string, number> = {}
  for (const [id, at] of Object.entries(value)) {
    if (typeof at !== 'number' || !Number.isFinite(at)) return undefined
    done[id] = at
  }
  return done
}

/** One stored day's checks; undefined when it is not one this page wrote. */
export function parseStoredDayChecks(
  json: string,
): StoredDayChecks | undefined {
  const value = JSON.parse(json) as Partial<
    Record<keyof StoredDayChecks, unknown>
  >
  const day = dayOf(value.day)
  const done = doneOf(value.done)
  if (
    value.schema !== 1 ||
    day === undefined ||
    done === undefined ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    return undefined
  return {
    schema: 1,
    day,
    done,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
