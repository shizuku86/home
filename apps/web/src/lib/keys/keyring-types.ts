import type { Store, UnlockedAccount, WireAccount } from '@shizuku86/e2ee'

export type KeyringStatus =
  'signed-out' | 'loading' | 'not-set-up' | 'locked' | 'unlocked' | 'error'

/** The vault contents (A.4): JSON only the owner can read. */
export type VaultContents = UnlockedAccount['vault']

export interface PendingSecret {
  /** Shown once (4.8). */
  recoveryKey: string
  /** Saves it after the user confirmed keeping the recovery key. */
  commit: () => Promise<void>
}

export interface Keyring {
  status: KeyringStatus
  error?: string
  /** The signing key fingerprint, in groups for reading out. */
  fingerprint?: string
  keyVersion?: string
  holding: boolean
  /** The signed-in user the keys belong to. */
  authUserId?: string
  /** The public keys and stored ciphertext as the server returned them. */
  account?: WireAccount
  /** The vault contents while unlocked. */
  vault?: VaultContents
  /**
   * Changes the vault: reads the newest version from the server, applies
   * `change` to a copy (return undefined to leave it), and stores it as the
   * next version. Retried when another tab or device wrote meanwhile, so
   * `change` must only depend on its argument and what it closes over.
   */
  updateVault: (
    change: (vault: VaultContents) => VaultContents | undefined,
  ) => Promise<VaultContents>
  /**
   * The newest vault contents this tab holds, read at the moment of the
   * call (unlike `vault`, already the result of an `updateVault` that has
   * just returned); undefined while locked.
   */
  readVault: () => VaultContents | undefined
  /** The version of the vault `readVault` gives; undefined while locked. */
  readVaultVersion: () => bigint | undefined
  /**
   * The keys' current unlock, as a mark to compare: the same object until
   * they are locked (or the user signs out), a new one at the next unlock;
   * undefined while locked.
   */
  currentUnlock: () => object | undefined
  refresh: () => Promise<void>
  /**
   * Creates the keys, guarded by the login password: the one this tab
   * signed in with, or `password`, checked with the server first.
   */
  prepareSetup: (password?: string) => Promise<PendingSecret>
  /** Opens the keys with the login password. */
  unlock: (password: string) => Promise<void>
  /** Opens them with the recovery key, then guards them with `password`. */
  recover: (recoveryKey: string, password: string) => Promise<void>
  lock: () => void
  prepareNewRecoveryKey: () => Promise<PendingSecret>
  setHolding: (hold: boolean) => Promise<void>
  /**
   * The encrypted store (docs/e2ee-design.md stage 3) while unlocked: the
   * audiences and items this user owns or shares in.
   */
  store?: Store
}
