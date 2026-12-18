import { RoutineTampered } from './routine-errors'
import type { StoredRoutineDay } from './routine-types'
import { dayOf } from '../weight/weight-values'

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

/** One stored morning, refused when it is not one this page wrote. */
export function parseStoredRoutineDay(json: string): StoredRoutineDay {
  const value = JSON.parse(json) as Partial<
    Record<keyof StoredRoutineDay, unknown>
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
    throw new RoutineTampered('a stored morning is not readable')
  return {
    schema: 1,
    day,
    done,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
