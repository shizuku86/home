import { encode } from '../canonical'
import type { BundleKind, KdfAlgorithm } from '../schemas'
import { bundlePlainSchema, bundleSchema } from '../schemas'

// The `key_bundle` row (docs/e2ee-design.md 5章, A.4): this user's secret
// keys, sealed with their password or their recovery key.

export interface BundleSecrets {
  userId: Uint8Array
  keyVersion: bigint
  signingSeed: Uint8Array
  receivingSecretKey: Uint8Array
  vaultKey: Uint8Array
}

/** A `key_bundle` row (docs/e2ee-design.md 5章). */
export interface BundleRow {
  userId: Uint8Array
  keyVersion: bigint
  kind: (typeof BundleKind)[keyof typeof BundleKind]
  kdf: (typeof KdfAlgorithm)[keyof typeof KdfAlgorithm]
  opslimit: bigint
  memlimit: bigint
  salt: Uint8Array
  nonce: Uint8Array
  ciphertext: Uint8Array
}

/** The salt of a recovery bundle, which runs no KDF. */
export const ZERO_SALT = new Uint8Array(16)

/** The row's header, bound to the ciphertext as associated data. */
export function bundleAd(row: Omit<BundleRow, 'nonce' | 'ciphertext'>) {
  return encode(bundleSchema, {
    userId: row.userId,
    keyVersion: row.keyVersion,
    kind: row.kind,
    kdf: row.kdf,
    opslimit: row.opslimit,
    memlimit: row.memlimit,
    salt: row.salt,
  })
}

export function bundlePlain(secrets: BundleSecrets) {
  return encode(bundlePlainSchema, { ...secrets })
}
