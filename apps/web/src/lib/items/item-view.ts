import { isoOf } from '../sealed-records/record-times'
import type { ItemView, StoredItem } from './item-types'

const iso = (value: number | null) =>
  value === null ? null : new Date(value).toISOString()

/** An item as the API answers it. */
export function itemViewOf(id: string, item: StoredItem): ItemView {
  return {
    id,
    name: item.name,
    category: item.category,
    notes: item.notes,
    startedAt: iso(item.startedAt),
    lifetimeDays: item.lifetimeDays,
    expiresAt: iso(item.expiresAt),
    reminderLeadDays: item.reminderLeadDays,
    status: item.status,
    remindAt: iso(item.remindAt),
    notifiedAt: iso(item.notifiedAt),
    createdAt: isoOf(item.createdAt),
    updatedAt: isoOf(item.updatedAt),
  }
}
