import { uuidString } from '../canonical'
import { toBase64 } from '../account'
import { sealIndex } from '../item-index'
import type { IndexEntry } from '../item-index'
import { newId } from '../items'
import { equalBytes } from '../sodium'
import { ownedAudience } from './audiences'
import { rowToWire } from './item-rows'
import { readEpoch } from './read-epoch'
import { sealWrite } from './seal-write'
import type { StoreContext } from './store-context'
import { StoreError } from './store-error'
import type { Audience, ItemWrite } from './store-types'
import type { WireContent } from './wire'

/** The most items one request writes (`MAX_BATCH` of the API). */
export const MAX_WRITE_BATCH = 20

/**
 * Writes items of one audience this user owns, `MAX_WRITE_BATCH` at a
 * time: each group and the audience's index change together, or not at
 * all. Returns the item IDs in order. Throws StoreConflict when the index
 * or an item changed since it was read, or an item is not at its
 * `expectedVersion`; groups written before that stay written.
 */
export async function writeItems(
  ctx: StoreContext,
  audienceId: string,
  writes: ItemWrite[],
): Promise<string[]> {
  const ids = writes.map((w) => w.id ?? uuidString(newId(ctx.sodium)))
  if (new Set(ids).size !== ids.length)
    throw new StoreError('an item is written twice', 400)
  const target = await ownedAudience(ctx, audienceId, 'only the owner writes')
  for (let start = 0; start < writes.length; start += MAX_WRITE_BATCH) {
    await writeGroup(
      ctx,
      target,
      writes.slice(start, start + MAX_WRITE_BATCH),
      ids.slice(start, start + MAX_WRITE_BATCH),
    )
  }
  return ids
}

/** Writes one group of items with the next version of the index. */
async function writeGroup(
  ctx: StoreContext,
  target: Audience,
  writes: ItemWrite[],
  ids: string[],
) {
  const { sodium } = ctx
  const epoch = target.statement.writeEpoch
  const content = await ctx.call<WireContent>(
    `/audiences/${target.id}/content?only=${ids.join(',')}`,
  )
  const read = readEpoch(ctx, target, epoch, content)
  if (!read) throw new StoreError('the audience key is missing')
  let entries: IndexEntry[] = read.entries
  const items = writes.map((input, i) => {
    const itemId = ids[i] as string
    const { row, entry } = sealWrite(ctx, target, read, input, itemId)
    entries = [
      ...entries.filter((e) => !equalBytes(e.itemId, entry.itemId)),
      entry,
    ]
    return {
      id: itemId,
      expectedVersion: (row.version - 1n).toString(),
      item: rowToWire(sodium, row, target.id),
    }
  })
  const indexVersion = read.indexVersion + 1n
  const index = sealIndex(
    sodium,
    read.key,
    ctx.own.signingSecretKey,
    {
      ownerId: ctx.me,
      audienceId: target.statement.audienceId,
      epoch,
      indexVersion,
    },
    entries,
  )
  await ctx.call('/sealed-items', {
    method: 'PUT',
    body: {
      items,
      index: {
        epoch: epoch.toString(),
        expectedVersion: read.indexVersion.toString(),
        version: indexVersion.toString(),
        nonce: toBase64(sodium, index.nonce),
        body: toBase64(sodium, index.ciphertext),
        signature: toBase64(sodium, index.signature),
      },
    },
  })
  ctx.deps.checkpoints.raise(
    ctx.checkpointKey('index', target.id, String(epoch)),
    indexVersion,
  )
}
