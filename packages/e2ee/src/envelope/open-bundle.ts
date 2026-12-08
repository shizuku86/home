import { decode } from '../canonical'
import { accountKeys, checkPasswordKdf, deriveSubkey } from '../keys'
import { BundleKind, KdfAlgorithm, bundlePlainSchema } from '../schemas'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { Sodium } from '../sodium'
import { aeadDecrypt } from '../aead'
import { ZERO_SALT, bundleAd } from './bundle-format'
import type { BundleRow, BundleSecrets } from './bundle-format'
import { passwordWrapKey } from './password-wrap-key'

export interface OpenBundleExpectation {
  /** The signed-in user. */
  userId: Uint8Array
  /** The newest key version this device has seen; older rows are a rollback. */
  minKeyVersion: bigint
  /** The public keys from the verified `user-key` certificate of this version. */
  signingPublicKey: Uint8Array
  receivingPublicKey: Uint8Array
}

/** Opens a key bundle row in the order of A.4. */
export function openBundle(
  sodium: Sodium,
  row: BundleRow,
  credential: { password: string } | { recoveryKey: Uint8Array },
  expect: OpenBundleExpectation,
): BundleSecrets {
  // 1. The row belongs to the signed-in user.
  if (!equalBytes(row.userId, expect.userId))
    throw new CryptoFormatError('bundle belongs to another user')
  // 2. The kind and KDF settings form an allowed combination.
  let wrapKey: Uint8Array
  if ('password' in credential) {
    if (row.kind !== BundleKind.password || row.kdf !== KdfAlgorithm.argon2id13)
      throw new CryptoFormatError('not a password bundle')
    checkPasswordKdf(row.opslimit, row.memlimit)
    // 3. Derive, then decrypt.
    wrapKey = passwordWrapKey(
      sodium,
      credential.password,
      row,
      'bundlePassword',
    )
  } else {
    if (
      row.kind !== BundleKind.recovery ||
      row.kdf !== KdfAlgorithm.none ||
      row.opslimit !== 0n ||
      row.memlimit !== 0n ||
      !equalBytes(row.salt, ZERO_SALT)
    )
      throw new CryptoFormatError('not a recovery bundle')
    wrapKey = deriveSubkey(sodium, credential.recoveryKey, 'bundleRecovery')
  }
  const plain = decode(
    bundlePlainSchema,
    aeadDecrypt(sodium, wrapKey, row.ciphertext, bundleAd(row), row.nonce),
  ) as unknown as BundleSecrets
  // 4. The plaintext names the same user and version as the row.
  if (
    !equalBytes(plain.userId, row.userId) ||
    plain.keyVersion !== row.keyVersion
  )
    throw new CryptoFormatError('bundle header mismatch')
  // 5. Not older than what this device has seen.
  if (row.keyVersion < expect.minKeyVersion)
    throw new CryptoFormatError('bundle rolled back')
  // 6. The secrets match the published public keys.
  const keys = accountKeys(sodium, plain.signingSeed, plain.receivingSecretKey)
  if (
    !equalBytes(keys.signingPublicKey, expect.signingPublicKey) ||
    !equalBytes(keys.receivingPublicKey, expect.receivingPublicKey)
  )
    throw new CryptoFormatError('bundle does not match the public keys')
  return plain
}
