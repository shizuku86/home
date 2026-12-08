import { uuidBytes } from '../canonical'
import { itemRowHash, sealItem } from '../items'
import type { IndexEntry } from '../item-index'
import type { ItemRow } from '../items'
import { ItemState } from '../schemas'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { EpochContent } from './read-epoch'
import type { StoreContext } from './store-context'
import { StoreConflict } from './store-conflict'
import { StoreError } from './store-error'
import type { Audience, ItemWrite } from './store-types'

/**
 * Seals one write as the next version of item `itemId` in the write epoch
 * `read`, with the index entry that lists it. It writes from the version
 * the owner's own index lists, never from an unlisted or altered row.
 */
export function sealWrite(
  ctx: StoreContext,
  target: Audience,
  read: EpochContent,
  input: ItemWrite,
  itemId: string,
): { row: ItemRow; entry: IndexEntry } {
  const { sodium } = ctx
  const idBytes = uuidBytes(itemId)
  const entry = read.entries.find((e) => equalBytes(e.itemId, idBytes))
  const current = read.rows.find((row) => equalBytes(row.itemId, idBytes))
  if (
    entry &&
    (!current ||
      current.version !== entry.itemVersion ||
      !equalBytes(itemRowHash(sodium, current), entry.rowHash))
  )
    throw new CryptoFormatError('stored item does not match the index')
  if (!entry && input.id && input.expectedVersion === undefined)
    throw new StoreError('item not found', 404)
  if (
    input.expectedVersion !== undefined &&
    input.expectedVersion !== (entry?.itemVersion ?? 0n)
  )
    throw new StoreConflict('the item changed since it was read', 409)
  if (entry?.state === ItemState.deleted)
    throw new StoreError('a deleted item stays deleted', 409)
  const version = (entry?.itemVersion ?? 0n) + 1n
  const row = sealItem(
    sodium,
    read.key,
    {
      itemId: idBytes,
      ownerId: ctx.me,
      kind: input.kind,
      state: input.json === undefined ? ItemState.deleted : ItemState.live,
      audienceId: target.statement.audienceId,
      epoch: target.statement.writeEpoch,
      version,
    },
    input.json ?? '',
  )
  return {
    row,
    entry: {
      itemId: idBytes,
      itemVersion: version,
      state: row.state,
      rowHash: itemRowHash(sodium, row),
    },
  }
}
