import { statuses } from './item-types'
import type { ItemStatus, StoredItem } from './item-types'
import { ItemsTampered } from './items-tampered'

const nullableNumber = (v: unknown) => v === null || typeof v === 'number'

/** One stored item, refused when it is not one this page wrote. */
export function parseStoredItem(json: string): StoredItem {
  const value = JSON.parse(json) as Partial<StoredItem>
  if (
    value.schema !== 1 ||
    typeof value.name !== 'string' ||
    !(value.category === null || typeof value.category === 'string') ||
    !(value.notes === null || typeof value.notes === 'string') ||
    !nullableNumber(value.startedAt) ||
    !nullableNumber(value.lifetimeDays) ||
    !nullableNumber(value.expiresAt) ||
    typeof value.reminderLeadDays !== 'number' ||
    !(statuses as readonly unknown[]).includes(value.status) ||
    !nullableNumber(value.remindAt) ||
    !nullableNumber(value.notifiedAt) ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new ItemsTampered('a stored item is not readable')
  return {
    schema: 1,
    name: value.name,
    category: value.category ?? null,
    notes: value.notes ?? null,
    startedAt: value.startedAt ?? null,
    lifetimeDays: value.lifetimeDays ?? null,
    expiresAt: value.expiresAt ?? null,
    reminderLeadDays: value.reminderLeadDays,
    status: value.status as ItemStatus,
    remindAt: value.remindAt ?? null,
    notifiedAt: value.notifiedAt ?? null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
