import type {
  BundleSecrets,
  Checkpoint,
  WireAccount,
  WirePasskeyUnlock,
} from '@shizuku86/e2ee'

import type { loadCrypto } from '../crypto'
import { loadHeldKeys, releaseHeldKeys } from '../device-keys'
import { passkeyFor } from '../login/passkey-login'
import { loginFor } from '../login/password-login'
import type { VaultContents } from './keyring-types'
import { api } from './keys-api'
import { unlockMessage } from './unlock-message'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
type Crypto = Awaited<ReturnType<typeof loadCrypto>>

/**
 * What opening the keys without asking came to. `releasedHeld`: the keys
 * kept on this device were for older keys, and were dropped on the way.
 */
export type QuietOpening = (
  | {
      kind: 'opened'
      secrets: BundleSecrets
      vaultVersion: bigint
      vault: VaultContents
      /** Opened with the keys kept on this device (nothing more to keep). */
      held: boolean
      /** The passkey that opened them, which already wraps them. */
      passkey?: string
    }
  /** The server's state is older or not authentic: nothing is opened. */
  | { kind: 'refused'; message: string }
  /** The password has to be asked for. */
  | { kind: 'locked' }
) & { releasedHeld: boolean }
/** The user changed meanwhile: the result is not used. */
type Stale = { kind: 'stale' }

/**
 * Opens the account's keys without asking for the password, if this tab
 * can: with the keys kept on this device, else right after a passkey login
 * with the keys that passkey wraps (2.6), else right after a password
 * login with that password.
 */
export async function openWithoutAsking({
  crypto: { e2ee, sodium },
  user,
  wire,
  checkpoint,
  stale,
}: {
  crypto: Crypto
  user: string
  wire: WireAccount
  checkpoint: () => Checkpoint
  stale: () => boolean
}): Promise<QuietOpening | Stale> {
  let releasedHeld = false
  const held = await loadHeldKeys(user)
  if (stale()) return { kind: 'stale' }
  if (held) {
    try {
      // Opens and authenticates the vault and checks the checkpoint,
      // exactly as unlocking with the password does.
      const kept = e2ee.unlockWithHeldSecrets(
        sodium,
        user,
        wire,
        held,
        checkpoint(),
      )
      return {
        kind: 'opened',
        secrets: kept.secrets,
        vaultVersion: kept.vaultVersion,
        vault: kept.vault,
        held: true,
        releasedHeld,
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      if (/rolled back|decryption failed/.test(message))
        // The server's state is older or not authentic: say so rather
        // than quietly asking for the password.
        return {
          kind: 'refused',
          message: /rolled back/.test(message)
            ? unlockMessage(cause)
            : say('open-without-asking.message'),
          releasedHeld,
        }
      // The account's keys changed since: forget the stale copy.
      await releaseHeldKeys(user).catch(() => undefined)
      if (stale()) return { kind: 'stale' }
      releasedHeld = true
    }
  }
  // Right after a passkey login in this tab: open with the keys this
  // passkey wraps (2.6), if it does yet.
  const proof = passkeyFor(user)
  if (proof) {
    try {
      const row = (await api(
        `/me/passkey/${encodeURIComponent(proof.credentialId)}`,
      )) as WirePasskeyUnlock
      if (stale()) return { kind: 'stale' }
      const result = e2ee.unlockWithPasskey(
        sodium,
        user,
        wire,
        row,
        proof.credentialId,
        proof.prf,
        checkpoint(),
      )
      return {
        kind: 'opened',
        secrets: result.secrets,
        vaultVersion: result.vaultVersion,
        vault: result.vault,
        held: false,
        passkey: proof.credentialId,
        releasedHeld,
      }
    } catch (cause) {
      if (stale()) return { kind: 'stale' }
      if (/rolled back/.test(String(cause)))
        return { kind: 'refused', message: unlockMessage(cause), releasedHeld }
      // Not wrapped by this passkey yet, or for older keys: the
      // password once, and the passkey wraps them from then on.
    }
  }
  // Right after a password login in this tab: open without asking.
  const login = loginFor(user)
  if (login) {
    try {
      const result = e2ee.unlockAccount(
        sodium,
        user,
        wire,
        { password: login.unlock },
        checkpoint(),
      )
      if (stale()) return { kind: 'stale' }
      return {
        kind: 'opened',
        secrets: result.secrets,
        vaultVersion: result.vaultVersion,
        vault: result.vault,
        held: false,
        releasedHeld,
      }
    } catch {
      // Not this login's password (changed since): ask for it.
    }
  }
  return { kind: 'locked', releasedHeld }
}
