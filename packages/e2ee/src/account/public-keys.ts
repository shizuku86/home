import { fingerprint, verifyCanonical } from '../keys'
import { KeyKind, userKeySchema } from '../schemas'
import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'
import { fromBase64 } from './base64'
import type { WirePublicKey } from './wire-account'

/**
 * Checks a self-signed certificate (the public keys of one key version,
 * signed by their own signing key, naming the user `userId`).
 */
export function checkPublicKeys(
  sodium: Sodium,
  userId: Uint8Array,
  wire: WirePublicKey,
) {
  const keyVersion = BigInt(wire.keyVersion)
  const signingPublicKey = fromBase64(sodium, wire.signingPublicKey, 32)
  const receivingPublicKey = fromBase64(sodium, wire.receivingPublicKey, 32)
  const ok = verifyCanonical(
    sodium,
    userKeySchema,
    {
      userId,
      keyVersion,
      signingPublicKey,
      receivingPublicKey,
      createdAt: BigInt(wire.createdAt),
    },
    fromBase64(sodium, wire.signature, 64),
    signingPublicKey,
  )
  if (!ok) throw new CryptoFormatError('public key certificate invalid')
  return { keyVersion, signingPublicKey, receivingPublicKey }
}

/** This account's signing key fingerprint, for showing to the user. */
export function ownFingerprint(
  sodium: Sodium,
  wire: WirePublicKey,
): Uint8Array {
  return fingerprint(
    sodium,
    KeyKind.signing,
    fromBase64(sodium, wire.signingPublicKey, 32),
  )
}
