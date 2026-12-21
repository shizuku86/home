import type { BundleSecrets, Checkpoint, WireAccount } from '@shizuku86/e2ee'

import { loadCrypto } from '../crypto'
import { KeyringError } from './keyring-error'
import type { VaultContents } from './keyring-types'
import { api } from './keys-api'
import { unlockMessage } from './unlock-message'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
/** What a vault change came to, with the keys it was made with. */
export type VaultWritten = {
  held: BundleSecrets
  vault: VaultContents
  /** Unchanged: `change` asked for nothing, and the vault is as read. */
  changed: boolean
  version: bigint
}

/**
 * Applies `change` to the vault as stored now and writes it over that
 * version; another tab or device writing first is met by reading again and
 * applying the change to theirs (twice at most).
 */
export async function writeVault({
  secrets,
  user,
  checkpoint,
  ensureCurrent,
  write,
  remember,
  change,
}: {
  /** The keys open now (read again on every attempt). */
  secrets: () => BundleSecrets | undefined
  user: string
  checkpoint: () => Checkpoint
  /** Throws once the signed-in user changed. */
  ensureCurrent: () => void
  write: (path: string, method: string, body: unknown) => Promise<void>
  remember: (keyVersion: bigint, vaultVersion: bigint) => void
  change: (vault: VaultContents) => VaultContents | undefined
}): Promise<VaultWritten> {
  const { e2ee, sodium } = await loadCrypto()
  for (let attempt = 1; ; attempt++) {
    const held = secrets()
    if (!held) throw new KeyringError(say('keyring-guards.keyring-error'))
    const body = (await api('/me')) as { account: WireAccount | null }
    ensureCurrent()
    if (!body.account) throw new KeyringError(say('write-vault.keyring-error'))
    let current
    try {
      current = e2ee.readVault(sodium, user, body.account, held, checkpoint())
    } catch (cause) {
      throw new KeyringError(unlockMessage(cause))
    }
    remember(held.keyVersion, current.vaultVersion)
    const next = change(structuredClone(current.vault))
    if (!next)
      return {
        held,
        vault: current.vault,
        changed: false,
        version: current.vaultVersion,
      }
    const sealed = e2ee.sealNextVault(sodium, held, current.vaultVersion, next)
    try {
      await write('/me/vault', 'PUT', {
        keyVersion: body.account.keyVersion,
        expectedVersion: current.vaultVersion.toString(),
        vault: sealed,
      })
    } catch (cause) {
      // Another tab or device wrote first: apply the change to theirs.
      if (cause instanceof KeyringError && cause.status === 409 && attempt < 3)
        continue
      throw cause
    }
    const version = BigInt(sealed.version)
    remember(held.keyVersion, version)
    return { held, vault: next, changed: true, version }
  }
}
