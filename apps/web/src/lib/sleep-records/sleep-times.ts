import { zonedTimeOf } from '../sealed-records/zoned-time'
import type { StoredSleep } from './sleep-types'

/** The longest a night is taken to last (as the API). */
export const day = 24 * 3_600_000

/** A time as the API takes it: with an offset, kept in UTC. */
export function timeOf(value: unknown): string | null | undefined {
  if (value === null) return null
  const ms = zonedTimeOf(value)
  if (ms === undefined) return undefined
  const iso = new Date(ms).toISOString()
  return /^\d{4}-/.test(iso) ? iso : undefined
}

/** At least one time, and waking after falling asleep. */
export const validTimes = (sleptAt: string | null, wokeAt: string | null) =>
  (sleptAt !== null || wokeAt !== null) &&
  (sleptAt === null ||
    wokeAt === null ||
    Date.parse(wokeAt) > Date.parse(sleptAt))

/** The latest moment of a record, as the API orders and compares them. */
export const latestOf = (r: StoredSleep) => (r.wokeAt ?? r.sleptAt) as string

/** `expectedUpdatedAt` as the API takes it, or null for none. */
export function expectedOf(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') return undefined
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? undefined : ms
}
