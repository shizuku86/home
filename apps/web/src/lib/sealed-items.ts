// Items (日用品・食品), encrypted (docs/e2ee-design.md stage 8). Each item
// is one encrypted item, of kind `trackedItem`, in an audience only its
// owner reads, read and written here in the browser (docs/items-api.md).

import { ItemEntries, writeItem } from './items/item-entries'
import { itemFieldsOf } from './items/item-fields'
import type { ItemFields } from './items/item-fields'
import type {
  ItemStatus,
  ItemView,
  ItemsStore,
  StoredItem,
} from './items/item-types'
import { itemViewOf } from './items/item-view'
import { remindAtOf } from './items/remind-at'
import { pageOf } from './sealed-records/list-page'
import type { ListPage } from './sealed-records/list-page'
import { RecordRefused, refusedPlan } from './sealed-records/record-refused'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
/** Which items a list shows: of one status, or due to be reminded of. */
export type ItemFilter = { status?: ItemStatus; due?: boolean }

const invalid = () => say('sealed-sleep-settings.record-refused')
const notFound = () => say('sealed-items.not-found')

/** Changing one of these sets the reminder again (as the API). */
const scheduleKeys = [
  'startedAt',
  'lifetimeDays',
  'expiresAt',
  'reminderLeadDays',
  'status',
]

export interface SealedItemsDeps {
  store: ItemsStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

export function createSealedItems(deps: SealedItemsDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new ItemEntries(deps.store, deps.audienceId)

  /** A page of the items `filter` picks: the soonest reminder first. */
  async function list(filter: ItemFilter, page: ListPage): Promise<ItemView[]> {
    await entries.refresh()
    const picked = entries.listed(filter.status ?? null, !!filter.due, now())
    return pageOf(picked, page).map(([id, { value }]) => itemViewOf(id, value))
  }

  /** Registers an item; refused when a field is not valid. */
  async function create(input: object): Promise<ItemView> {
    const fields = itemFieldsOf(input as Record<string, unknown>, false) as
      ItemFields | undefined
    // A lifetime counts from a start: one without it is refused.
    const remindAt = fields && remindAtOf(fields)
    if (!fields || remindAt === undefined) throw new RecordRefused(invalid())
    const id = newId()
    await entries.refresh()
    return entries.change(() => {
      const at = now()
      const item: StoredItem = {
        schema: 1,
        ...fields,
        remindAt,
        notifiedAt: null,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [writeItem(id, 0n, item)],
        result: () => itemViewOf(id, item),
      }
    })
  }

  /** Changes the fields given of an item; the others stay. */
  async function update(id: string, input: object): Promise<ItemView> {
    const fields = itemFieldsOf(input as Record<string, unknown>, true)
    if (!fields || !Object.keys(fields).length)
      throw new RecordRefused(invalid())
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(id)
      if (!entry) return refusedPlan(notFound())
      const merged = { ...entry.value, ...fields }
      const remindAt = remindAtOf(merged)
      if (remindAt === undefined) return refusedPlan(invalid())
      const reset = scheduleKeys.some((key) => key in fields)
      const item: StoredItem = {
        ...merged,
        remindAt,
        notifiedAt: reset ? null : entry.value.notifiedAt,
        updatedAt: now(),
      }
      return {
        changes: [writeItem(id, entry.version, item)],
        result: () => itemViewOf(id, item),
      }
    })
  }

  /** Marks a reminder that came as seen; seen again keeps the first time. */
  async function acknowledge(id: string): Promise<ItemView> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(id)
      const at = now()
      if (
        !entry ||
        entry.value.status !== 'active' ||
        entry.value.remindAt === null ||
        entry.value.remindAt > at
      )
        return refusedPlan(notFound())
      const item: StoredItem = {
        ...entry.value,
        notifiedAt: entry.value.notifiedAt ?? at,
        updatedAt: at,
      }
      return {
        changes: [writeItem(id, entry.version, item)],
        result: () => itemViewOf(id, item),
      }
    })
  }

  /** Deletes an item. */
  async function remove(id: string): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(id)
      if (!entry) return refusedPlan(notFound())
      return {
        changes: [writeItem(id, entry.version)],
        result: () => undefined,
      }
    })
  }

  return { list, create, update, acknowledge, remove }
}

export type SealedItems = ReturnType<typeof createSealedItems>
