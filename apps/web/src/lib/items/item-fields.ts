import { isInt, textOf } from '../sealed-records/request-values'
import { statuses } from './item-types'
import type { StoredItem } from './item-types'
import { zonedTimeOf } from '../sealed-records/zoned-time'

/** The fields a request sets. */
export type ItemFields = Omit<
  StoredItem,
  'schema' | 'remindAt' | 'notifiedAt' | 'createdAt' | 'updatedAt'
>
const fieldNames = [
  'name',
  'category',
  'notes',
  'startedAt',
  'lifetimeDays',
  'expiresAt',
  'reminderLeadDays',
  'status',
] as const

/** One field as the API's schema takes it; undefined when refused. */
function fieldOf(
  key: (typeof fieldNames)[number],
  value: unknown,
): { value: unknown } | undefined {
  const nullable = (rule: (v: unknown) => unknown) =>
    value === null ? { value: null } : wrap(rule(value))
  const wrap = (v: unknown) => (v === undefined ? undefined : { value: v })
  switch (key) {
    case 'name':
      return wrap(textOf(value, 1, 300))
    case 'category':
      return nullable((v) => textOf(v, 1, 100))
    case 'notes':
      return nullable((v) => textOf(v, 0, 5000))
    case 'startedAt':
    case 'expiresAt':
      return nullable(zonedTimeOf)
    case 'lifetimeDays':
      return nullable((v) => (isInt(v, 1, 36500) ? v : undefined))
    case 'reminderLeadDays':
      return wrap(isInt(value, 0, 36500) ? value : undefined)
    case 'status':
      return wrap(
        typeof value === 'string' &&
          (statuses as readonly string[]).includes(value)
          ? value
          : undefined,
      )
  }
}

/**
 * The fields of a body, as the API's strict schemas take them: an unknown
 * key is refused; a POST fills in the defaults.
 */
export function itemFieldsOf(
  body: Record<string, unknown>,
  partial: boolean,
): Partial<ItemFields> | undefined {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(body))
    if (!(fieldNames as readonly string[]).includes(key)) return undefined
  for (const key of fieldNames) {
    if (!(key in body) || body[key] === undefined) continue
    const field = fieldOf(key, body[key])
    if (!field) return undefined
    out[key] = field.value
  }
  if (partial) return out
  if (out.name === undefined) return undefined
  return {
    category: null,
    notes: null,
    startedAt: null,
    lifetimeDays: null,
    expiresAt: null,
    reminderLeadDays: 0,
    status: 'active',
    ...out,
  }
}
