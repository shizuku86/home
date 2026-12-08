import type { BundleSecrets } from '../envelope'
import { accountKeys, signCanonical } from '../keys'
import { userKeySchema } from '../schemas'
import type { Sodium } from '../sodium'
import { accountId } from './account-id'
import { EMPTY_VAULT } from './account-types'
import type { CreatedAccount } from './account-types'
import { sealNextVault } from './account-vault'
import { toBase64 } from './base64'
import { reissueRecoveryKey, rewrapWithPassword } from './rewrap'

/**
 * Creates the account key bundle (3章): signing and receiving keys and the
 * vault key, wrapped by the master password and by a new recovery key, the
 * self-signed public key certificate, and an empty vault.
 */
export function createAccount(
  sodium: Sodium,
  authUserId: string,
  masterPassword: string,
  now: Date,
): CreatedAccount {
  const userId = accountId(sodium, authUserId)
  const secrets: BundleSecrets = {
    userId,
    keyVersion: 1n,
    signingSeed: sodium.randombytes_buf(32),
    receivingSecretKey: sodium.randombytes_buf(32),
    vaultKey: sodium.randombytes_buf(32),
  }
  const recovery = reissueRecoveryKey(sodium, secrets)
  const keys = accountKeys(
    sodium,
    secrets.signingSeed,
    secrets.receivingSecretKey,
  )
  const createdAt = BigInt(Math.floor(now.getTime() / 1000))
  const certificate = {
    userId,
    keyVersion: secrets.keyVersion,
    signingPublicKey: keys.signingPublicKey,
    receivingPublicKey: keys.receivingPublicKey,
    createdAt,
  }
  return {
    recoveryKey: recovery.recoveryKey,
    secrets,
    wire: {
      keyVersion: secrets.keyVersion.toString(),
      signingPublicKey: toBase64(sodium, keys.signingPublicKey),
      receivingPublicKey: toBase64(sodium, keys.receivingPublicKey),
      createdAt: createdAt.toString(),
      signature: toBase64(
        sodium,
        signCanonical(
          sodium,
          userKeySchema,
          certificate,
          keys.signingSecretKey,
        ),
      ),
      bundles: [
        rewrapWithPassword(sodium, secrets, masterPassword),
        recovery.bundle,
      ],
      // Version 1: the one after "none yet".
      vault: sealNextVault(sodium, secrets, 0n, EMPTY_VAULT),
    },
  }
}
