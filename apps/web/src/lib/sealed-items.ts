// Items (日用品・食品), encrypted (docs/e2ee-design.md stage 8). Each item
// is one encrypted item, of kind `trackedItem`, in an audience only its
// owner reads. `createSealedItems` answers the items page's requests
// (docs/items-api.md) from the encrypted items, here in the browser.

import { ItemEntries, writeItem } from './items/item-entries'
import type { ItemPlan } from './items/item-entries'
import { itemFieldsOf } from './items/item-fields'
import type { ItemFields } from './items/item-fields'
import { statuses } from './items/item-types'
import type {
  ItemStatus,
  ItemsResponse,
  ItemsStore,
  StoredItem,
} from './items/item-types'
import { itemViewOf } from './items/item-view'
import { remindAtOf } from './items/remind-at'
import { recordPage } from './sealed-records/record-page'
import {
  answer,
  fail,
  invalid,
  notFound,
} from './sealed-records/record-response'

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
  const change = (plan: () => ItemPlan) => entries.change(plan)

  /** `GET /`: the items asked for, a page at a time. */
  function list(query: URLSearchParams) {
    const status = query.get('status')
    const due = query.get('due') ?? 'false'
    const page = recordPage(query)
    if (
      (status !== null && !(statuses as readonly string[]).includes(status)) ||
      (due !== 'true' && due !== 'false') ||
      !page
    )
      return invalid()
    const picked = entries.listed(
      status as ItemStatus | null,
      due === 'true',
      now(),
    )
    return answer(
      200,
      picked
        .slice(page.offset, page.offset + page.limit)
        .map(([id, { value }]) => itemViewOf(id, value)),
    )
  }

  function create(body: Record<string, unknown>) {
    const fields = itemFieldsOf(body, false) as ItemFields | undefined
    if (!fields) return invalid()
    const remindAt = remindAtOf(fields)
    if (remindAt === undefined)
      return fail(400, 'lifetimeDays requires startedAt')
    const id = newId()
    return change(() => {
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
        result: () => answer(201, itemViewOf(id, item)),
      }
    })
  }

  function patch(id: string, body: Record<string, unknown>) {
    const fields = itemFieldsOf(body, true)
    if (!fields || !Object.keys(fields).length) return invalid()
    return change(() => {
      const entry = entries.get(id)
      if (!entry) return { changes: [], result: notFound }
      const merged = { ...entry.value, ...fields }
      const remindAt = remindAtOf(merged)
      if (remindAt === undefined)
        return {
          changes: [],
          result: () => fail(400, 'lifetimeDays requires startedAt'),
        }
      const reset = scheduleKeys.some((key) => key in fields)
      const item: StoredItem = {
        ...merged,
        remindAt,
        notifiedAt: reset ? null : entry.value.notifiedAt,
        updatedAt: now(),
      }
      return {
        changes: [writeItem(id, entry.version, item)],
        result: () => answer(200, itemViewOf(id, item)),
      }
    })
  }

  /** Marks a reminder that came as seen; seen again keeps the first time. */
  function acknowledge(id: string) {
    return change(() => {
      const entry = entries.get(id)
      const at = now()
      if (
        !entry ||
        entry.value.status !== 'active' ||
        entry.value.remindAt === null ||
        entry.value.remindAt > at
      )
        return { changes: [], result: () => fail(404, 'Due item not found') }
      const item: StoredItem = {
        ...entry.value,
        notifiedAt: entry.value.notifiedAt ?? at,
        updatedAt: at,
      }
      return {
        changes: [writeItem(id, entry.version, item)],
        result: () => answer(200, itemViewOf(id, item)),
      }
    })
  }

  function remove(id: string) {
    return change(() => {
      const entry = entries.get(id)
      if (!entry) return { changes: [], result: notFound }
      return {
        changes: [writeItem(id, entry.version)],
        result: () => answer(204),
      }
    })
  }

  /**
   * Answers one request of the items API (`path` below `/api/v1/items`,
   * query included), as docs/items-api.md describes.
   */
  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<ItemsResponse> {
    await entries.refresh()
    const url = new URL(path || '/', 'https://items.invalid')
    const route = url.pathname.replace(/\/+$/, '')
    if (route === '' && method === 'GET') return list(url.searchParams)
    const input = (body ?? {}) as Record<string, unknown>
    if (typeof input !== 'object' || Array.isArray(input)) return invalid()
    if (route === '' && method === 'POST') return create(input)
    const ack = /^\/([^/]+)\/acknowledge$/.exec(route)
    if (ack && method === 'POST') return acknowledge(decodeURIComponent(ack[1]))
    const match = /^\/([^/]+)$/.exec(route)
    if (match) {
      const id = decodeURIComponent(match[1])
      if (id.length > 100) return invalid()
      if (method === 'GET') {
        const entry = entries.get(id)
        return entry ? answer(200, itemViewOf(id, entry.value)) : notFound()
      }
      if (method === 'PATCH') return patch(id, input)
      if (method === 'DELETE') return remove(id)
    }
    return notFound()
  }

  return { request }
}

export type SealedItems = ReturnType<typeof createSealedItems>
