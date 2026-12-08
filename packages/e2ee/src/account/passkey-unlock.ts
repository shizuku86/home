import { aeadDecrypt, aeadEncrypt } from '../aead'
import type { BundleSecrets } from '../envelope'
import { deriveSubkey } from '../keys'
import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'
import { accountId } from './account-id'
import type { Checkpoint, UnlockedAccount } from './account-types'
import { fromBase64, toBase64 } from './base64'
import { encodeSecrets, unlockWithHeldSecrets } from './held-secrets'
import type { WireAccount } from './wire-account'

// Passkey unlock (docs/e2ee-design.md 2.6): the account secrets wrapped by
// a key derived from a passkey's PRF output, one row per passkey.

export interface WirePasskeyUnlock {
  keyVersion: string
  nonce: string
  ciphertext: string
}

/** The PRF input: the same for every passkey of this app. */
export function passkeyPrfSalt(sodium: Sodium): Uint8Array {
  return sodium.crypto_generichash(
    32,
    new TextEncoder().encode('shizuku86-home passkey prf v1'),
    null,
  )
}

/** Binds a row to its user, passkey and key version. */
function passkeyAd(
  sodium: Sodium,
  userId: Uint8Array,
  credentialId: string,
  keyVersion: bigint,
) {
  return new TextEncoder().encode(
    `shizuku86/passkey-unlock/v1
${toBase64(sodium, userId)}
${credentialId}
${keyVersion}`,
  )
}

function passkeyKey(sodium: Sodium, prf: Uint8Array) {
  if (prf.length !== 32)
    throw new CryptoFormatError('PRF output must be 32 bytes')
  return deriveSubkey(sodium, prf, 'passkey')
}

/** Wraps the open account secrets with a passkey's PRF output. */
export function sealForPasskey(
  sodium: Sodium,
  secrets: BundleSecrets,
  credentialId: string,
  prf: Uint8Array,
): WirePasskeyUnlock {
  const { nonce, ciphertext } = aeadEncrypt(
    sodium,
    passkeyKey(sodium, prf),
    encodeSecrets(secrets),
    passkeyAd(sodium, secrets.userId, credentialId, secrets.keyVersion),
  )
  return {
    keyVersion: secrets.keyVersion.toString(),
    nonce: toBase64(sodium, nonce),
    ciphertext: toBase64(sodium, ciphertext),
  }
}

/**
 * Opens the account with a passkey's row: the secrets must still be this
 * user's current, certified keys, and the vault is checked as always.
 */
export function unlockWithPasskey(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  row: WirePasskeyUnlock,
  credentialId: string,
  prf: Uint8Array,
  checkpoint: Checkpoint,
): UnlockedAccount {
  let bytes: Uint8Array
  try {
    bytes = aeadDecrypt(
      sodium,
      passkeyKey(sodium, prf),
      fromBase64(sodium, row.ciphertext),
      passkeyAd(
        sodium,
        accountId(sodium, authUserId),
        credentialId,
        BigInt(row.keyVersion),
      ),
      fromBase64(sodium, row.nonce, 24),
    )
  } catch {
    // Any of it (a bad row, a wrong passkey) is said the same way.
    throw new CryptoFormatError('decryption failed')
  }
  return unlockWithHeldSecrets(sodium, authUserId, wire, bytes, checkpoint)
}
