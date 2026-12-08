import { decode, encode } from '../canonical'
import type { BundleSecrets } from '../envelope'
import { accountKeys } from '../keys'
import { bundlePlainSchema } from '../schemas'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { Sodium } from '../sodium'
import { accountId } from './account-id'
import type { Checkpoint, UnlockedAccount } from './account-types'
import { openAccountVault } from './account-vault'
import { checkPublicKeys } from './public-keys'
import type { WireAccount } from './wire-account'

// Secrets already open: kept on this device (4.7), or open in this tab.
// They are used only while they are still this user's current, certified
// keys, and the vault is checked against the checkpoint as always.

/** Serialises the secrets for keeping them on this device (4.7). */
export function encodeSecrets(secrets: BundleSecrets): Uint8Array {
  return encode(bundlePlainSchema, { ...secrets })
}

/**
 * Opens the account with secrets kept on this device (4.7): they must still
 * belong to this user's current, certified public keys and key version, and
 * the vault is authenticated and checked against the checkpoint exactly as
 * when unlocking with the password.
 */
export function unlockWithHeldSecrets(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  bytes: Uint8Array,
  checkpoint: Checkpoint,
): UnlockedAccount {
  const secrets = matchSecrets(
    sodium,
    authUserId,
    wire,
    decode(bundlePlainSchema, bytes) as unknown as BundleSecrets,
  )
  if (secrets.keyVersion < checkpoint.keyVersion)
    throw new CryptoFormatError('key version rolled back')
  const { vault, vaultVersion } = openAccountVault(
    sodium,
    secrets,
    wire,
    checkpoint,
  )
  return { secrets, vault, vaultVersion, needsRewrap: false }
}

/**
 * Reads the vault again with the secrets already open in this tab (before
 * changing it): the keys must still be this user's current ones, and the
 * vault is authenticated and checked against the checkpoint.
 */
export function readVault(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  secrets: BundleSecrets,
  checkpoint: Checkpoint,
): { vault: UnlockedAccount['vault']; vaultVersion: bigint } {
  matchSecrets(sodium, authUserId, wire, secrets)
  return openAccountVault(sodium, secrets, wire, checkpoint)
}

/** Refuses secrets that are not this user's current, certified keys. */
function matchSecrets(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  secrets: BundleSecrets,
): BundleSecrets {
  const userId = accountId(sodium, authUserId)
  const keys = checkPublicKeys(sodium, userId, wire)
  const derived = accountKeys(
    sodium,
    secrets.signingSeed,
    secrets.receivingSecretKey,
  )
  if (
    !equalBytes(secrets.userId, userId) ||
    secrets.keyVersion !== keys.keyVersion ||
    !equalBytes(derived.signingPublicKey, keys.signingPublicKey) ||
    !equalBytes(derived.receivingPublicKey, keys.receivingPublicKey)
  )
    throw new CryptoFormatError('kept keys no longer match the account')
  return secrets
}
