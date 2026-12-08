import type { PinnedKey } from '../invite'
import type { Vault } from './store-types'

// What the API of apps/api/src/sealed.ts sends and receives, and what the
// vault keeps for the store.

/** What this user's vault keeps for the store. */
export interface StoreVault extends Vault {
  /** Keys of the audiences this user owns, per epoch (3章). */
  audiences?: Record<string, { keys: Record<string, string> }>
  /** The audience only this user can read. */
  privateAudience?: string
  /** The audience of this user's accepted followers (4.9). */
  followersAudience?: string
  contacts?: Record<string, PinnedKey & { name: string }>
}

export interface WireAudience {
  id: string
  ownerId: string
  ownerName: string
  version: string
  writeEpoch: string
  readableEpochs: string[]
  statement: string
  signature: string
  grants: { epoch: string; wrappedKey: string; signature: string }[]
  members: { memberId: string; epoch: string }[]
}

export interface WireItem {
  id: string
  ownerId: string
  kind: number
  audienceId: string
  epoch: string
  version: string
  state: number
  contentId: string
  wrapNonce: string
  wrappedDataKey: string
  contentNonce: string
  ciphertext: string
}

export interface WireIndex {
  epoch: string
  version: string
  nonce: string
  body: string
  signature: string
}

/** An audience's content as served: its signed indexes and its rows. */
export interface WireContent {
  indexes: WireIndex[]
  items: WireItem[]
}
