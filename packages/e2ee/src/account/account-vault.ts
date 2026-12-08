import { openVault, sealVault } from '../envelope'
import type { BundleSecrets } from '../envelope'
import type { Sodium } from '../sodium'
import type { Checkpoint, UnlockedAccount } from './account-types'
import { fromBase64, toBase64 } from './base64'
import type { WireAccount, WireVault } from './wire-account'

/** Authenticates and opens the vault, refusing a rolled-back one (8.5). */
export function openAccountVault(
  sodium: Sodium,
  secrets: BundleSecrets,
  wire: WireAccount,
  checkpoint: Checkpoint,
) {
  const vaultVersion = BigInt(wire.vault.version)
  const vault = JSON.parse(
    openVault(
      sodium,
      secrets.vaultKey,
      { userId: secrets.userId, keyVersion: secrets.keyVersion, vaultVersion },
      {
        nonce: fromBase64(sodium, wire.vault.nonce, 24),
        ciphertext: fromBase64(sodium, wire.vault.ciphertext),
      },
      {
        userId: secrets.userId,
        minKeyVersion: checkpoint.keyVersion,
        minVaultVersion: checkpoint.vaultVersion,
      },
    ),
  ) as UnlockedAccount['vault']
  return { vault, vaultVersion }
}

/** The next vault version, sealed with the same vault key. */
export function sealNextVault(
  sodium: Sodium,
  secrets: BundleSecrets,
  currentVersion: bigint,
  contents: UnlockedAccount['vault'],
): WireVault {
  const version = currentVersion + 1n
  const sealed = sealVault(
    sodium,
    secrets.vaultKey,
    {
      userId: secrets.userId,
      keyVersion: secrets.keyVersion,
      vaultVersion: version,
    },
    JSON.stringify(contents),
  )
  return {
    version: version.toString(),
    nonce: toBase64(sodium, sealed.nonce),
    ciphertext: toBase64(sodium, sealed.ciphertext),
  }
}
