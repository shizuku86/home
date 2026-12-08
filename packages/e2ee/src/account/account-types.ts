import type { BundleSecrets } from '../envelope'
import type { WireAccount } from './wire-account'

/** A fresh, empty vault (A.4: JSON with a schema version). */
export const EMPTY_VAULT = { schema: 1 } as const

export interface CreatedAccount {
  /** Shown once; the user must keep it (4.8). */
  recoveryKey: string
  secrets: BundleSecrets
  wire: WireAccount
}

/** What this device remembers to detect a server serving older state (8.5). */
export interface Checkpoint {
  keyVersion: bigint
  vaultVersion: bigint
}

export interface UnlockedAccount {
  secrets: BundleSecrets
  /** The vault contents. */
  vault: { schema: number; [key: string]: unknown }
  vaultVersion: bigint
  /** The password row's KDF settings are weaker than today's: rewrap it. */
  needsRewrap: boolean
}
