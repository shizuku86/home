import type { StoredSleep } from './sleep-types'

/** `nap` as the API takes it: a boolean, or undefined when it is not one. */
export const napOf = (value: unknown): boolean | undefined =>
  typeof value === 'boolean' ? value : undefined

/** The record with `nap` set: the field is kept only when true. */
export function withNap(record: StoredSleep, nap: boolean): StoredSleep {
  const next: StoredSleep = { ...record }
  delete next.nap
  return nap ? { ...next, nap: true } : next
}
