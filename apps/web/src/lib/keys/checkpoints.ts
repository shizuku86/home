import type * as E2eeModule from '@shizuku86/e2ee'

/**
 * The rollback checkpoint (8.5) is kept outside the `shizuku86:` storage
 * that sign-out clears: forgetting it would let a server serve an older
 * key or vault state to this device after the next sign-in. It holds only
 * version numbers.
 */
const CHECKPOINT_PREFIX = 'shizuku86-e2ee-checkpoint:'

export function readCheckpoint(authUserId: string) {
  try {
    const text = window.localStorage.getItem(CHECKPOINT_PREFIX + authUserId)
    return text
      ? (JSON.parse(text) as { keyVersion: string; vaultVersion: string })
      : undefined
  } catch {
    return undefined
  }
}

const STORE_CHECKPOINT_PREFIX = 'shizuku86-e2ee-store:'

/** The store's checkpoints (8.5), kept like the keyring's own. */
export const storeCheckpoints: E2eeModule.CheckpointStore = {
  get: (key) => {
    try {
      return BigInt(
        window.localStorage.getItem(STORE_CHECKPOINT_PREFIX + key) ?? '0',
      )
    } catch {
      return 0n
    }
  },
  raise: (key, value) => {
    try {
      if (value > storeCheckpoints.get(key))
        window.localStorage.setItem(
          STORE_CHECKPOINT_PREFIX + key,
          value.toString(),
        )
    } catch {
      // Storage blocked: this device simply cannot detect rollbacks.
    }
  },
}

export function writeCheckpoint(
  authUserId: string,
  value: { keyVersion: string; vaultVersion: string },
) {
  try {
    window.localStorage.setItem(
      CHECKPOINT_PREFIX + authUserId,
      JSON.stringify(value),
    )
  } catch {
    // Storage blocked: this device simply cannot detect rollbacks.
  }
}
