import type { UnlockedAccount } from '../account'
import type { AudienceStatement } from '../audience-statement'
import type { BundleSecrets } from '../envelope'
import type { ItemRow } from '../items'
import type { Sodium } from '../sodium'

export type Vault = UnlockedAccount['vault']

export interface StoreTransport {
  /** Sends one API request (`path` below `/api/v1`) and returns its status and JSON. */
  request: (
    path: string,
    init?: { method?: string; body?: unknown },
  ) => Promise<{ status: number; json: unknown }>
}

/** Remembers the highest versions this device has seen (8.5). */
export interface CheckpointStore {
  get: (key: string) => bigint
  raise: (key: string, value: bigint) => void
}

export interface StoreDeps {
  sodium: Sodium
  transport: StoreTransport
  authUserId: string
  /** The keys it signs and receives with: the user's, or a persona's. */
  secrets: Pick<BundleSecrets, 'signingSeed' | 'receivingSecretKey'>
  signingPublicKey: string
  readVault: () => Vault
  updateVault: (change: (vault: Vault) => Vault | undefined) => Promise<Vault>
  checkpoints: CheckpointStore
}

/** An audience whose statement checked out, with the keys this user holds. */
export interface Audience {
  id: string
  ownerId: string
  ownerName: string
  owned: boolean
  statement: AudienceStatement
  /** Audience keys by epoch: all for an owner, the granted ones for a member. */
  keys: Map<bigint, Uint8Array>
}

export interface StoredItem {
  id: string
  kind: number
  version: bigint
  state: number
  /** The content (JSON text); empty for a tombstone. */
  json: string
}

/** One item to write (see `writeItems`). */
export interface ItemWrite {
  kind: ItemRow['kind']
  /** Omitted for a new item. */
  id?: string
  /** The content; undefined writes the item's tombstone. */
  json?: string
  /**
   * The version this write replaces (0 for an item that must not exist
   * yet); StoreConflict when it is not the stored one.
   */
  expectedVersion?: bigint
}

export interface AudienceContent {
  items: StoredItem[]
  /**
   * What did not match the owner's signed index (8.5): rows the server held
   * back, served in another version, or added. Mismatched and unlisted rows
   * are left out of `items`.
   */
  problems: { missing: string[]; mismatched: string[]; unlisted: string[] }
  /**
   * The newest epoch read and its index version: what the content was read
   * at, so the server can tell a copy made from it is not out of date (the
   * version goes up with every write). Absent if no epoch was readable.
   */
  latestIndex?: { epoch: string; version: string }
}
