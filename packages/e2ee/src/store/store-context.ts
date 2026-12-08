import { accountId, fromBase64 } from '../account'
import { accountKeys } from '../keys'
import type { Sodium } from '../sodium'
import { StoreConflict } from './store-conflict'
import { StoreError } from './store-error'
import type { StoreDeps } from './store-types'
import type { StoreVault } from './wire'

/** What every part of the store works with: the deps and this user's keys. */
export interface StoreContext {
  deps: StoreDeps
  sodium: Sodium
  authUserId: string
  /** This user's account ID, as it is signed. */
  me: Uint8Array
  own: ReturnType<typeof accountKeys>
  /** Sends one request; StoreConflict on 409, StoreError on other failures. */
  call: <T>(
    path: string,
    init?: { method?: string; body?: unknown },
  ) => Promise<T>
  vault: () => StoreVault
  /** The owner's signing key this user trusts, or undefined. */
  trustedOwnerKey: (ownerId: string) => Uint8Array | undefined
  /** The key of a checkpoint (8.5) of this user. */
  checkpointKey: (kind: string, ...parts: string[]) => string
}

export function createStoreContext(deps: StoreDeps): StoreContext {
  const { sodium, transport, authUserId } = deps
  const own = accountKeys(
    sodium,
    deps.secrets.signingSeed,
    deps.secrets.receivingSecretKey,
  )
  const vault = () => deps.readVault() as StoreVault

  return {
    deps,
    sodium,
    authUserId,
    me: accountId(sodium, authUserId),
    own,
    async call<T>(
      path: string,
      init?: { method?: string; body?: unknown },
    ): Promise<T> {
      const response = await transport.request(path, init)
      if (response.status === 409)
        throw new StoreConflict('the stored state changed', 409)
      if (response.status >= 400)
        throw new StoreError(
          `request failed (${response.status})`,
          response.status,
        )
      return response.json as T
    },
    vault,
    trustedOwnerKey(ownerId) {
      if (ownerId === authUserId) return own.signingPublicKey
      const pinned = vault().contacts?.[ownerId]
      return pinned
        ? fromBase64(sodium, pinned.signingPublicKey, 32)
        : undefined
    },
    checkpointKey(kind, ...parts) {
      return `${kind}:${authUserId}:${parts.join(':')}`
    },
  }
}
