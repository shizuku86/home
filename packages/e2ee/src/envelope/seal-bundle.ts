import { PASSWORD_KDF, deriveSubkey } from '../keys'
import { BundleKind, KdfAlgorithm } from '../schemas'
import type { Sodium } from '../sodium'
import { aeadEncrypt } from '../aead'
import { ZERO_SALT, bundleAd, bundlePlain } from './bundle-format'
import type { BundleRow, BundleSecrets } from './bundle-format'
import { passwordWrapKey } from './password-wrap-key'

// Sealing the key bundle. The `…Fixed` variants take the nonce and salt as
// arguments, for the test vectors only.

export function sealBundleWithPasswordFixed(
  sodium: Sodium,
  secrets: BundleSecrets,
  password: string,
  options: { salt?: Uint8Array; nonce?: Uint8Array } = {},
): BundleRow {
  const salt = options.salt ?? sodium.randombytes_buf(16)
  const header = {
    userId: secrets.userId,
    keyVersion: secrets.keyVersion,
    kind: BundleKind.password,
    kdf: KdfAlgorithm.argon2id13,
    opslimit: PASSWORD_KDF.opslimit,
    memlimit: PASSWORD_KDF.memlimit,
    salt,
  }
  const sealed = aeadEncrypt(
    sodium,
    passwordWrapKey(sodium, password, header, 'bundlePassword'),
    bundlePlain(secrets),
    bundleAd(header),
    options.nonce,
  )
  return { ...header, ...sealed }
}

export function sealBundleWithRecoveryFixed(
  sodium: Sodium,
  secrets: BundleSecrets,
  recoveryKey: Uint8Array,
  options: { nonce?: Uint8Array } = {},
): BundleRow {
  const header = {
    userId: secrets.userId,
    keyVersion: secrets.keyVersion,
    kind: BundleKind.recovery,
    kdf: KdfAlgorithm.none,
    opslimit: 0n,
    memlimit: 0n,
    salt: ZERO_SALT,
  }
  const sealed = aeadEncrypt(
    sodium,
    deriveSubkey(sodium, recoveryKey, 'bundleRecovery'),
    bundlePlain(secrets),
    bundleAd(header),
    options.nonce,
  )
  return { ...header, ...sealed }
}

/** Seals the bundle with the password, with a fresh salt and nonce. */
export function sealBundleWithPassword(
  sodium: Sodium,
  secrets: BundleSecrets,
  password: string,
): BundleRow {
  return sealBundleWithPasswordFixed(sodium, secrets, password)
}

/** Seals the bundle with the recovery key, with a fresh nonce. */
export function sealBundleWithRecovery(
  sodium: Sodium,
  secrets: BundleSecrets,
  recoveryKey: Uint8Array,
): BundleRow {
  return sealBundleWithRecoveryFixed(sodium, secrets, recoveryKey)
}
