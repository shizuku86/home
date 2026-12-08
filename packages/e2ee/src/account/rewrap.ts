import { sealBundleWithPassword, sealBundleWithRecovery } from '../envelope'
import type { BundleSecrets } from '../envelope'
import { expandRecoverySeed, formatShortRecoveryKey } from '../keys'
import type { Sodium } from '../sodium'
import { bundleToWire } from './bundle-wire'
import type { WireBundle } from './wire-account'

/** A new password row for the same secrets (8.1; not a revocation, 4.8). */
export function rewrapWithPassword(
  sodium: Sodium,
  secrets: BundleSecrets,
  masterPassword: string,
): WireBundle {
  return bundleToWire(
    sodium,
    sealBundleWithPassword(sodium, secrets, masterPassword),
  )
}

/** A new recovery key and its row for the same secrets (not a revocation, 4.8). */
export function reissueRecoveryKey(
  sodium: Sodium,
  secrets: BundleSecrets,
): { recoveryKey: string; bundle: WireBundle } {
  const seed = sodium.randombytes_buf(16)
  const key = expandRecoverySeed(sodium, seed)
  return {
    recoveryKey: formatShortRecoveryKey(seed),
    bundle: bundleToWire(sodium, sealBundleWithRecovery(sodium, secrets, key)),
  }
}
