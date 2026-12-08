import { CryptoFormatError } from '../sodium'
import type { Sodium } from '../sodium'

// Stretching a password with Argon2id, within bounds (docs/e2ee-design.md A.3).

/** Argon2id settings for new password-wrapped rows. Measured values go here (12章). */
export const PASSWORD_KDF = { opslimit: 3n, memlimit: 64n * 1024n * 1024n }
/** Settings outside this range are rejected before Argon2id runs (A.3). */
export const PASSWORD_KDF_LIMITS = {
  opslimit: { min: 2n, max: 10n },
  memlimit: { min: 32n * 1024n * 1024n, max: 256n * 1024n * 1024n },
}

export function checkPasswordKdf(opslimit: bigint, memlimit: bigint) {
  const { opslimit: ops, memlimit: mem } = PASSWORD_KDF_LIMITS
  if (opslimit < ops.min || opslimit > ops.max)
    throw new CryptoFormatError('opslimit out of range')
  if (memlimit < mem.min || memlimit > mem.max)
    throw new CryptoFormatError('memlimit out of range')
}

/** True when a row's settings are weaker than the current constants and it should be rewrapped. */
export function isWeakerThanCurrent(opslimit: bigint, memlimit: bigint) {
  return opslimit < PASSWORD_KDF.opslimit || memlimit < PASSWORD_KDF.memlimit
}

/** The password as bytes: NFC-normalised UTF-8, surrounding spaces kept. */
export function passwordBytes(password: string): Uint8Array {
  return new TextEncoder().encode(password.normalize('NFC'))
}

/** Argon2id13 → 32 bytes. Checks the settings first, so a hostile row cannot stall the page. */
export function derivePasswordKey(
  sodium: Sodium,
  password: string,
  salt: Uint8Array,
  opslimit: bigint,
  memlimit: bigint,
): Uint8Array {
  checkPasswordKdf(opslimit, memlimit)
  if (salt.length !== 16) throw new CryptoFormatError('salt must be 16 bytes')
  return sodium.crypto_pwhash(
    32,
    passwordBytes(password),
    salt,
    Number(opslimit),
    Number(memlimit),
    sodium.crypto_pwhash_ALG_ARGON2ID13,
  )
}
