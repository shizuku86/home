import { uuidBytes } from '../canonical'
import { accountId, fromBase64, toBase64 } from '../account'
import type { ItemRow } from '../items'
import type { Sodium } from '../sodium'
import type { WireItem } from './wire'

// Item rows between the API's form (base64 text) and the bytes they are
// checked and opened as.

export function rowFromWire(sodium: Sodium, row: WireItem): ItemRow {
  return {
    itemId: uuidBytes(row.id),
    ownerId: accountId(sodium, row.ownerId),
    kind: row.kind as ItemRow['kind'],
    state: row.state as ItemRow['state'],
    audienceId: uuidBytes(row.audienceId),
    epoch: BigInt(row.epoch),
    version: BigInt(row.version),
    contentId: fromBase64(sodium, row.contentId, 16),
    wrapNonce: fromBase64(sodium, row.wrapNonce, 24),
    wrappedDataKey: fromBase64(sodium, row.wrappedDataKey, 48),
    contentNonce: fromBase64(sodium, row.contentNonce, 24),
    ciphertext: fromBase64(sodium, row.ciphertext),
  }
}

/** A sealed row as the API takes it (`PUT /sealed-items`). */
export function rowToWire(sodium: Sodium, row: ItemRow, audienceId: string) {
  return {
    kind: row.kind,
    audienceId,
    epoch: row.epoch.toString(),
    version: row.version.toString(),
    state: row.state,
    contentId: toBase64(sodium, row.contentId),
    wrapNonce: toBase64(sodium, row.wrapNonce),
    wrappedDataKey: toBase64(sodium, row.wrappedDataKey),
    contentNonce: toBase64(sodium, row.contentNonce),
    ciphertext: toBase64(sodium, row.ciphertext),
  }
}
