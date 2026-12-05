import { ITEM_KIND, parseStoredItem } from './sealed-items'
import type { ItemView, ItemsStore, StoredItem } from './sealed-items'

// Moves the plaintext items into encrypted storage (docs/e2ee-design.md
// stage 8), as soon as the keys are open: nothing is asked of the user.
// The server deletes the plaintext rows as it records the move.

export interface ItemsMoveState {
  sealed: boolean
  audienceId: string | null
  /** Raised by every change to the items (see the API). */
  revision: number
}

export interface ItemsMoveDeps {
  store: ItemsStore
  /** GET /api/v1/items/sealed. */
  state: () => Promise<ItemsMoveState>
  /** One page of plaintext items (GET /api/v1/items). */
  page: (offset: number) => Promise<ItemView[]>
  /** The audience to write to (kept in the vault before anything). */
  audience: () => Promise<string>
  /** POST /api/v1/items/sealed: false when the items changed meanwhile. */
  markSealed: (move: {
    audienceId: string
    revision: number
  }) => Promise<boolean>
}

/** The items changed while they were moved: move them again. */
export class ItemsMoveConflict extends Error {}

const PAGE = 100
const time = (value: string | null) =>
  value === null ? null : Date.parse(value)

export function storedItemOf(view: ItemView): StoredItem {
  return {
    schema: 1,
    name: view.name,
    category: view.category,
    notes: view.notes,
    startedAt: time(view.startedAt),
    lifetimeDays: view.lifetimeDays,
    expiresAt: time(view.expiresAt),
    reminderLeadDays: view.reminderLeadDays,
    status: view.status,
    remindAt: time(view.remindAt),
    notifiedAt: time(view.notifiedAt),
    createdAt: Date.parse(view.createdAt),
    updatedAt: Date.parse(view.updatedAt),
  }
}

const same = (a: StoredItem, b: StoredItem) =>
  JSON.stringify(a) === JSON.stringify(b)

/**
 * Runs the move once. Resolves with the audience the items are in now, or
 * throws (ItemsMoveConflict when they changed meanwhile: nothing is lost,
 * and the next run sends only what differs).
 */
export async function moveItems(deps: ItemsMoveDeps): Promise<string> {
  const before = await deps.state()
  if (before.sealed && before.audienceId) return before.audienceId

  const plain: ItemView[] = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await deps.page(offset)
    plain.push(...page)
    if (page.length < PAGE) break
  }

  const audienceId = await deps.audience()
  const read = async () => {
    const content = await deps.store.readAudience(audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new Error('the moved items do not match their index')
    return new Map(
      content.items.filter((i) => i.kind === ITEM_KIND).map((i) => [i.id, i]),
    )
  }

  const existing = await read()
  const wanted = new Map<string, StoredItem>()
  const writes: {
    kind: typeof ITEM_KIND
    id: string
    json?: string
    expectedVersion: bigint
  }[] = []
  for (const view of plain) {
    const item = existing.get(view.id)
    if (item && item.state !== 1)
      throw new Error('a moved item cannot be written again')
    const stored = storedItemOf(view)
    wanted.set(view.id, stored)
    if (item && same(parseStoredItem(item.json), stored)) continue
    writes.push({
      kind: ITEM_KIND,
      id: view.id,
      json: JSON.stringify(stored),
      expectedVersion: item?.version ?? 0n,
    })
  }
  // Gone from the plaintext items since an earlier run sent them.
  for (const [id, item] of existing)
    if (item.state === 1 && !wanted.has(id))
      writes.push({ kind: ITEM_KIND, id, expectedVersion: item.version })
  if (writes.length) await deps.store.writeItems(audienceId, writes)

  // Read back and compare every item before switching.
  const moved = await read()
  for (const [id, stored] of wanted) {
    const item = moved.get(id)
    if (!item || item.state !== 1 || !same(parseStoredItem(item.json), stored))
      throw new Error('a moved item does not match')
  }
  for (const [id, item] of moved)
    if (item.state === 1 && !wanted.has(id))
      throw new Error('an extra item was moved')

  if (!(await deps.markSealed({ audienceId, revision: before.revision })))
    throw new ItemsMoveConflict()
  return audienceId
}
