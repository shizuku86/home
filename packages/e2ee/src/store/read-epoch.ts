import { fromBase64 } from '../account'
import { openIndex } from '../item-index'
import type { IndexEntry } from '../item-index'
import type { ItemRow } from '../items'
import { CryptoFormatError, equalBytes } from '../sodium'
import { rowFromWire } from './item-rows'
import type { StoreContext } from './store-context'
import type { Audience } from './store-types'
import type { WireContent } from './wire'

/** One epoch of an audience, read and checked. */
export interface EpochContent {
  key: Uint8Array
  rows: ItemRow[]
  /** The owner's signed index; empty when there is none yet. */
  entries: IndexEntry[]
  /** The index's version; 0 when there is none yet. */
  indexVersion: bigint
}

/**
 * Reads and checks one epoch: its signed index and its rows. Undefined
 * when this user has no key for it or does not trust its owner. An index
 * older than one this device saw, or gone after it was seen, is refused.
 */
export function readEpoch(
  ctx: StoreContext,
  target: Audience,
  epoch: bigint,
  content: WireContent,
): EpochContent | undefined {
  const { sodium, deps } = ctx
  const key = target.keys.get(epoch)
  const ownerKey = ctx.trustedOwnerKey(target.ownerId)
  if (!key || !ownerKey) return undefined
  const wireIndex = content.indexes.find((i) => BigInt(i.epoch) === epoch)
  const rows = content.items
    .filter((row) => BigInt(row.epoch) === epoch)
    .map((row) => rowFromWire(sodium, row))
  const checkpoint = ctx.checkpointKey('index', target.id, String(epoch))
  const seen = deps.checkpoints.get(checkpoint)
  let entries: IndexEntry[] = []
  let indexVersion = 0n
  if (wireIndex) {
    indexVersion = BigInt(wireIndex.version)
    entries = openIndex(
      sodium,
      key,
      ownerKey,
      {
        ownerId: target.statement.ownerId,
        audienceId: target.statement.audienceId,
        epoch,
        indexVersion,
      },
      seen,
      {
        nonce: fromBase64(sodium, wireIndex.nonce, 24),
        ciphertext: fromBase64(sodium, wireIndex.body),
        signature: fromBase64(sodium, wireIndex.signature, 64),
      },
    )
    deps.checkpoints.raise(checkpoint, indexVersion)
  } else if (seen > 0n) {
    throw new CryptoFormatError('index rolled back')
  }
  for (const row of rows)
    if (!equalBytes(row.ownerId, target.statement.ownerId))
      throw new CryptoFormatError('item names another owner')
  return { key, rows, entries, indexVersion }
}
