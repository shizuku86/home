import type { RecordResponse } from '../sealed-records/record-response'
import type { SealedStore } from '../sealed-records/sealed-store'

export const ITEM_KIND = 7

/** An item's statuses, as stored. */
export const statuses = ['active', 'consumed', 'discarded'] as const
export type ItemStatus = (typeof statuses)[number]

export interface StoredItem {
  schema: 1
  name: string
  category: string | null
  notes: string | null
  startedAt: number | null
  lifetimeDays: number | null
  expiresAt: number | null
  reminderLeadDays: number
  status: ItemStatus
  remindAt: number | null
  notifiedAt: number | null
  createdAt: number
  updatedAt: number
}

/** An item as the API answers it. */
export interface ItemView {
  id: string
  name: string
  category: string | null
  notes: string | null
  startedAt: string | null
  lifetimeDays: number | null
  expiresAt: string | null
  reminderLeadDays: number
  status: ItemStatus
  remindAt: string | null
  notifiedAt: string | null
  createdAt: string
  updatedAt: string
}

export type ItemsStore = SealedStore<typeof ITEM_KIND>

export type ItemsResponse = RecordResponse
