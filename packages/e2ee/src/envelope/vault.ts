import { encode } from '../canonical'
import { deriveSubkey } from '../keys'
import { vaultSchema } from '../schemas'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { Sodium } from '../sodium'
import { aeadDecrypt, aeadEncrypt } from '../aead'
import { decodeText, encodeText } from '../text'

// The vault (A.4): this user's private JSON, sealed with the vault key.

export interface VaultHeader {
  userId: Uint8Array
  keyVersion: bigint
  vaultVersion: bigint
}

export interface OpenVaultExpectation {
  /** The signed-in user. */
  userId: Uint8Array
  /** The newest key version this device has seen. */
  minKeyVersion: bigint
  /** This device's checkpoint of the vault version (8.5). */
  minVaultVersion: bigint
}

/** Seals the vault with `nonce`, for the test vectors only. */
export function sealVaultFixed(
  sodium: Sodium,
  vaultKey: Uint8Array,
  header: VaultHeader,
  json: string,
  options: { nonce?: Uint8Array } = {},
) {
  return aeadEncrypt(
    sodium,
    deriveSubkey(sodium, vaultKey, 'vault'),
    encodeText(json),
    encode(vaultSchema, { ...header }),
    options.nonce,
  )
}

/** Seals the vault with a fresh nonce. */
export function sealVault(
  sodium: Sodium,
  vaultKey: Uint8Array,
  header: VaultHeader,
  json: string,
) {
  return sealVaultFixed(sodium, vaultKey, header, json)
}

/** Checks the row's header against this device's knowledge, then decrypts. */
export function openVault(
  sodium: Sodium,
  vaultKey: Uint8Array,
  header: VaultHeader,
  sealed: { nonce: Uint8Array; ciphertext: Uint8Array },
  expect: OpenVaultExpectation,
): string {
  if (!equalBytes(header.userId, expect.userId))
    throw new CryptoFormatError('vault belongs to another user')
  if (header.keyVersion < expect.minKeyVersion)
    throw new CryptoFormatError('vault key version rolled back')
  if (header.vaultVersion < expect.minVaultVersion)
    throw new CryptoFormatError('vault rolled back')
  const plain = aeadDecrypt(
    sodium,
    deriveSubkey(sodium, vaultKey, 'vault'),
    sealed.ciphertext,
    encode(vaultSchema, { ...header }),
    sealed.nonce,
  )
  return decodeText(plain)
}
