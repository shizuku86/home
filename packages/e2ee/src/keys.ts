import { encode } from './canonical'
import type { Record, Schema } from './canonical'
import type { KeyKind } from './schemas'
import { fingerprintSchema, inviteSchema } from './schemas'
import { CryptoFormatError, equalBytes } from './sodium'
import type { Sodium } from './sodium'

// Key derivation, fingerprints and signatures (docs/e2ee-design.md 2.4,
// 4.8, appendix A.1 and A.3).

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

/** The `crypto_kdf` registry of A.3. Each context is used with subkey ID 1 only. */
export const KDF_CONTEXTS = {
  bundlePassword: 's86bndlp',
  bundleRecovery: 's86bndlr',
  vault: 's86vault',
  deviceCache: 's86cache',
  audienceWrap: 's86audwr',
  audienceIndex: 's86audix',
  invite: 's86invit',
  export: 's86exprt',
  loginAuth: 's86logau',
  loginUnlock: 's86logun',
  passkey: 's86pkprf',
} as const

export type KdfPurpose = keyof typeof KDF_CONTEXTS

export function deriveSubkey(
  sodium: Sodium,
  key: Uint8Array,
  purpose: KdfPurpose,
): Uint8Array {
  if (key.length !== 32) throw new CryptoFormatError('key must be 32 bytes')
  return sodium.crypto_kdf_derive_from_key(32, 1, KDF_CONTEXTS[purpose], key)
}

/** Domain of the login salt (2.5): one per normalised e-mail address. */
const LOGIN_SALT_DOMAIN = 'shizuku86-home login v1\n'

/** The e-mail address as the login salt uses it. */
export function normalizeLoginEmail(email: string): string {
  return email.trim().toLowerCase()
}

export interface LoginSecrets {
  /**
   * Sent to the server as the login password instead of the password: it
   * proves the password without revealing it or `unlock`.
   */
  auth: string
  /**
   * Opens the account's password row in place of a separate master
   * password. Never leaves the browser.
   */
  unlock: string
}

/**
 * Splits the login password into what the server checks and what opens the
 * keys (docs/e2ee-design.md 2.5): Argon2id over the password, salted by
 * the e-mail address, then two independent subkeys.
 */
export function deriveLoginSecrets(
  sodium: Sodium,
  email: string,
  password: string,
): LoginSecrets {
  const salt = sodium.crypto_generichash(
    16,
    new TextEncoder().encode(LOGIN_SALT_DOMAIN + normalizeLoginEmail(email)),
    null,
  )
  const seed = derivePasswordKey(
    sodium,
    password,
    salt,
    PASSWORD_KDF.opslimit,
    PASSWORD_KDF.memlimit,
  )
  const text = (purpose: KdfPurpose) =>
    sodium.to_base64(
      deriveSubkey(sodium, seed, purpose),
      sodium.base64_variants.URLSAFE_NO_PADDING,
    )
  const secrets = { auth: text('loginAuth'), unlock: text('loginUnlock') }
  seed.fill(0)
  return secrets
}

export function fingerprint(
  sodium: Sodium,
  kind: (typeof KeyKind)[keyof typeof KeyKind],
  publicKey: Uint8Array,
): Uint8Array {
  return sodium.crypto_generichash(
    32,
    encode(fingerprintSchema, { kind, publicKey }),
    null,
  )
}

function safetyDigits(fp: Uint8Array): string {
  let digits = ''
  for (let i = 0; i < 30; i += 5) {
    let chunk = 0n
    for (let j = 0; j < 5; j++) chunk = (chunk << 8n) | BigInt(fp[i + j]!)
    digits += (chunk % 100000n).toString().padStart(5, '0')
  }
  return digits
}

/**
 * The 60-digit number two people read out to each other (2.4). Both sides
 * get the same number: the half for the smaller fingerprint comes first.
 */
export function safetyNumber(a: Uint8Array, b: Uint8Array): string {
  if (a.length !== 32 || b.length !== 32)
    throw new CryptoFormatError('fingerprints must be 32 bytes')
  let first = a
  let second = b
  for (let i = 0; i < 32; i++) {
    if (a[i] === b[i]) continue
    if (a[i]! > b[i]!) [first, second] = [b, a]
    break
  }
  const digits = safetyDigits(first) + safetyDigits(second)
  return digits.match(/.{5}/g)!.join(' ')
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** A recovery key: 32 random bytes shown as 52 Crockford Base32 characters in groups of 4 (4.8). */
export function formatRecoveryKey(key: Uint8Array): string {
  if (key.length !== 32) throw new CryptoFormatError('recovery key length')
  let bits = 0n
  for (const byte of key) bits = (bits << 8n) | BigInt(byte)
  bits <<= 4n // 256 bits padded to 260 = 52 × 5
  let text = ''
  for (let i = 51; i >= 0; i--)
    text += CROCKFORD[Number((bits >> BigInt(i * 5)) & 31n)]
  return text.match(/.{4}/g)!.join('-')
}

/**
 * A short recovery key (A.3): 128 random bits as 26 Crockford characters
 * (padded to 130 bits), in groups of 4. Expanded to the recovery root by
 * `expandRecoverySeed`.
 */
export function formatShortRecoveryKey(seed: Uint8Array): string {
  if (seed.length !== 16) throw new CryptoFormatError('recovery key length')
  let bits = 0n
  for (const byte of seed) bits = (bits << 8n) | BigInt(byte)
  bits <<= 2n // 128 bits padded to 130 = 26 x 5
  let text = ''
  for (let i = 25; i >= 0; i--)
    text += CROCKFORD[Number((bits >> BigInt(i * 5)) & 31n)]
  return text.match(/.{1,4}/g)!.join('-')
}

/**
 * Reads a recovery key as typed: the long form (52 characters, the 32-byte
 * root itself) or the short form (26 characters, a 16-byte seed).
 */
export function parseRecoveryKey(text: string): Uint8Array {
  const cleaned = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0')
  const shape =
    cleaned.length === 52
      ? { bytes: 32, pad: 4n }
      : cleaned.length === 26
        ? { bytes: 16, pad: 2n }
        : undefined
  if (!shape) throw new CryptoFormatError('recovery key length')
  let bits = 0n
  for (const char of cleaned) {
    const value = CROCKFORD.indexOf(char)
    if (value < 0) throw new CryptoFormatError('recovery key character')
    bits = (bits << 5n) | BigInt(value)
  }
  if ((bits & ((1n << shape.pad) - 1n)) !== 0n)
    throw new CryptoFormatError('recovery key padding')
  bits >>= shape.pad
  const key = new Uint8Array(shape.bytes)
  for (let i = shape.bytes - 1; i >= 0; i--) {
    key[i] = Number(bits & 255n)
    bits >>= 8n
  }
  return key
}

/** The 32-byte recovery root of a short key's 16-byte seed (A.3). */
export function expandRecoverySeed(sodium: Sodium, seed: Uint8Array) {
  if (seed.length !== 16) throw new CryptoFormatError('recovery key length')
  const domain = new TextEncoder().encode('shizuku86-home recovery v2\n')
  const input = new Uint8Array(domain.length + seed.length)
  input.set(domain)
  input.set(seed, domain.length)
  return sodium.crypto_generichash(32, input, null)
}

/** Ed25519 signature over the canonical encoding. */
export function signCanonical(
  sodium: Sodium,
  schema: Schema,
  record: Record,
  signingSecretKey: Uint8Array,
): Uint8Array {
  return sodium.crypto_sign_detached(encode(schema, record), signingSecretKey)
}

export function verifyCanonical(
  sodium: Sodium,
  schema: Schema,
  record: Record,
  signature: Uint8Array,
  signingPublicKey: Uint8Array,
): boolean {
  if (signature.length !== 64 || signingPublicKey.length !== 32) return false
  return sodium.crypto_sign_verify_detached(
    signature,
    encode(schema, record),
    signingPublicKey,
  )
}

/** The account keys rebuilt from the secrets in a key bundle. */
export function accountKeys(
  sodium: Sodium,
  signingSeed: Uint8Array,
  receivingSecretKey: Uint8Array,
) {
  const signing = sodium.crypto_sign_seed_keypair(signingSeed)
  return {
    signingPublicKey: signing.publicKey,
    signingSecretKey: signing.privateKey,
    receivingPublicKey: sodium.crypto_scalarmult_base(receivingSecretKey),
    receivingSecretKey,
  }
}

/** The invite `proof` (4.1 step 6): HMAC keyed by a subkey of the invite secret `s`. */
export function inviteProof(
  sodium: Sodium,
  inviteSecret: Uint8Array,
  fields: Record,
): Uint8Array {
  return sodium.crypto_auth(
    encode(inviteSchema, fields),
    deriveSubkey(sodium, inviteSecret, 'invite'),
  )
}

export function verifyInviteProof(
  sodium: Sodium,
  inviteSecret: Uint8Array,
  fields: Record,
  proof: Uint8Array,
): boolean {
  if (proof.length !== sodium.crypto_auth_BYTES) return false
  return equalBytes(inviteProof(sodium, inviteSecret, fields), proof)
}
