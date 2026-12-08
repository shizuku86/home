import { openBundle } from '../envelope'
import {
  expandRecoverySeed,
  isWeakerThanCurrent,
  parseRecoveryKey,
} from '../keys'
import { BundleKind } from '../schemas'
import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'
import { accountId } from './account-id'
import type { Checkpoint, UnlockedAccount } from './account-types'
import { openAccountVault } from './account-vault'
import { bundleFromWire } from './bundle-wire'
import { checkPublicKeys } from './public-keys'
import type { WireAccount } from './wire-account'

/** Opens the account with the master password or the recovery key. */
export function unlockAccount(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  credential: { password: string } | { recoveryKey: string },
  checkpoint: Checkpoint,
): UnlockedAccount {
  const userId = accountId(sodium, authUserId)
  const keys = checkPublicKeys(sodium, userId, wire)
  const kind =
    'password' in credential ? BundleKind.password : BundleKind.recovery
  const row = wire.bundles.find((bundle) => bundle.kind === kind)
  if (!row) throw new CryptoFormatError('bundle missing')
  const bundle = bundleFromWire(sodium, userId, keys.keyVersion, row)
  const secrets = openBundle(
    sodium,
    bundle,
    'password' in credential
      ? { password: credential.password }
      : { recoveryKey: recoveryRoot(sodium, credential.recoveryKey) },
    {
      userId,
      minKeyVersion: checkpoint.keyVersion,
      signingPublicKey: keys.signingPublicKey,
      receivingPublicKey: keys.receivingPublicKey,
    },
  )
  const { vault, vaultVersion } = openAccountVault(
    sodium,
    secrets,
    wire,
    checkpoint,
  )
  const passwordRow = wire.bundles.find(
    (candidate) => candidate.kind === BundleKind.password,
  )
  return {
    secrets,
    vault,
    vaultVersion,
    needsRewrap:
      passwordRow !== undefined &&
      isWeakerThanCurrent(
        BigInt(passwordRow.opslimit),
        BigInt(passwordRow.memlimit),
      ),
  }
}

/** The recovery root of a typed key, long (32 bytes) or short (a seed). */
function recoveryRoot(sodium: Sodium, text: string) {
  const parsed = parseRecoveryKey(text)
  return parsed.length === 16 ? expandRecoverySeed(sodium, parsed) : parsed
}
