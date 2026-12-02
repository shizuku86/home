import { decode, encode } from './canonical'
import {
  openBundle,
  openVault,
  sealBundleWithPassword,
  sealBundleWithRecovery,
  sealVault,
} from './envelope'
import type { BundleRow, BundleSecrets } from './envelope'
import {
  accountKeys,
  deriveSubkey,
  fingerprint,
  expandRecoverySeed,
  formatShortRecoveryKey,
  isWeakerThanCurrent,
  parseRecoveryKey,
  signCanonical,
  verifyCanonical,
} from './keys'
import {
  BundleKind,
  KeyKind,
  bundlePlainSchema,
  userIdSchema,
  userKeySchema,
} from './schemas'
import { CryptoFormatError, equalBytes } from './sodium'
import type { Sodium } from './sodium'

// Account-level operations of stage 2 (docs/e2ee-design.md 3, 4.7, 4.8, 8.1):
// creating the key bundle, unlocking it, and rewrapping it. The wire format
// is JSON with byte strings in unpadded base64url and u64 values as decimal
// strings; the API stores what it receives and cannot read any of it.

export function toBase64(sodium: Sodium, bytes: Uint8Array): string {
  return sodium.to_base64(bytes, sodium.base64_variants.URLSAFE_NO_PADDING)
}

export function fromBase64(
  sodium: Sodium,
  text: string,
  length?: number,
): Uint8Array {
  let bytes: Uint8Array
  try {
    bytes = sodium.from_base64(text, sodium.base64_variants.URLSAFE_NO_PADDING)
  } catch {
    throw new CryptoFormatError('invalid base64url')
  }
  if (length !== undefined && bytes.length !== length)
    throw new CryptoFormatError(`expected ${length} bytes`)
  return bytes
}

/** The 16-byte account ID used inside every signed record (A.1). */
export function accountId(sodium: Sodium, authUserId: string): Uint8Array {
  return sodium.crypto_generichash(
    16,
    encode(userIdSchema, { authUserId }),
    null,
  )
}

export interface WireBundle {
  /** Set by the server on read; a bundle replacement names the one it read. */
  revision?: string
  kind: number
  kdf: number
  opslimit: string
  memlimit: string
  salt: string
  nonce: string
  ciphertext: string
}

export interface WireVault {
  version: string
  nonce: string
  ciphertext: string
}

export interface WireAccount {
  keyVersion: string
  signingPublicKey: string
  receivingPublicKey: string
  createdAt: string
  signature: string
  bundles: WireBundle[]
  vault: WireVault
}

export function bundleToWire(sodium: Sodium, row: BundleRow): WireBundle {
  return {
    kind: row.kind,
    kdf: row.kdf,
    opslimit: row.opslimit.toString(),
    memlimit: row.memlimit.toString(),
    salt: toBase64(sodium, row.salt),
    nonce: toBase64(sodium, row.nonce),
    ciphertext: toBase64(sodium, row.ciphertext),
  }
}

function bundleFromWire(
  sodium: Sodium,
  userId: Uint8Array,
  keyVersion: bigint,
  wire: WireBundle,
): BundleRow {
  return {
    userId,
    keyVersion,
    kind: wire.kind as BundleRow['kind'],
    kdf: wire.kdf as BundleRow['kdf'],
    opslimit: BigInt(wire.opslimit),
    memlimit: BigInt(wire.memlimit),
    salt: fromBase64(sodium, wire.salt, 16),
    nonce: fromBase64(sodium, wire.nonce, 24),
    ciphertext: fromBase64(sodium, wire.ciphertext),
  }
}

/** A fresh, empty vault (A.4: JSON with a schema version). */
export const EMPTY_VAULT = { schema: 1 } as const

export interface CreatedAccount {
  /** Shown once; the user must keep it (4.8). */
  recoveryKey: string
  secrets: BundleSecrets
  wire: WireAccount
}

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
  const recoverySeed = sodium.randombytes_buf(16)
  const recoveryKey = expandRecoverySeed(sodium, recoverySeed)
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
  const vault = sealVault(
    sodium,
    secrets.vaultKey,
    { userId, keyVersion: secrets.keyVersion, vaultVersion: 1n },
    JSON.stringify(EMPTY_VAULT),
  )
  return {
    recoveryKey: formatShortRecoveryKey(recoverySeed),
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
        bundleToWire(
          sodium,
          sealBundleWithPassword(sodium, secrets, masterPassword),
        ),
        bundleToWire(
          sodium,
          sealBundleWithRecovery(sodium, secrets, recoveryKey),
        ),
      ],
      vault: {
        version: '1',
        nonce: toBase64(sodium, vault.nonce),
        ciphertext: toBase64(sodium, vault.ciphertext),
      },
    },
  }
}

/** What this device remembers to detect a server serving older state (8.5). */
export interface Checkpoint {
  keyVersion: bigint
  vaultVersion: bigint
}

export interface UnlockedAccount {
  secrets: BundleSecrets
  /** The vault contents. */
  vault: { schema: number; [key: string]: unknown }
  vaultVersion: bigint
  /** The password row's KDF settings are weaker than today's: rewrap it. */
  needsRewrap: boolean
}

/** The public half of an account's keys, as the API returns them. */
export type WirePublicKey = Pick<
  WireAccount,
  | 'keyVersion'
  | 'signingPublicKey'
  | 'receivingPublicKey'
  | 'createdAt'
  | 'signature'
>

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
/** Authenticates and opens the vault, refusing a rolled-back one (8.5). */
function openAccountVault(
  sodium: Sodium,
  secrets: BundleSecrets,
  wire: WireAccount,
  checkpoint: Checkpoint,
) {
  const vaultVersion = BigInt(wire.vault.version)
  const vault = JSON.parse(
    openVault(
      sodium,
      secrets.vaultKey,
      { userId: secrets.userId, keyVersion: secrets.keyVersion, vaultVersion },
      {
        nonce: fromBase64(sodium, wire.vault.nonce, 24),
        ciphertext: fromBase64(sodium, wire.vault.ciphertext),
      },
      {
        userId: secrets.userId,
        minKeyVersion: checkpoint.keyVersion,
        minVaultVersion: checkpoint.vaultVersion,
      },
    ),
  ) as UnlockedAccount['vault']
  return { vault, vaultVersion }
}

/** Opens the account with the master password or the recovery key. */
export function unlockAccount(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  credential: { password: string } | { recoveryKey: string },
  checkpoint: Checkpoint,
): UnlockedAccount {
  const userId = accountId(sodium, authUserId)
  const keys = checkPublicKeys(sodium, userId, wire)
  const kind =
    'password' in credential ? BundleKind.password : BundleKind.recovery
  const row = wire.bundles.find((bundle) => bundle.kind === kind)
  if (!row) throw new CryptoFormatError('bundle missing')
  const bundle = bundleFromWire(sodium, userId, keys.keyVersion, row)
  const secrets = openBundle(
    sodium,
    bundle,
    'password' in credential
      ? { password: credential.password }
      : { recoveryKey: recoveryRoot(sodium, credential.recoveryKey) },
    {
      userId,
      minKeyVersion: checkpoint.keyVersion,
      signingPublicKey: keys.signingPublicKey,
      receivingPublicKey: keys.receivingPublicKey,
    },
  )
  const { vault, vaultVersion } = openAccountVault(
    sodium,
    secrets,
    wire,
    checkpoint,
  )
  const passwordRow = wire.bundles.find(
    (candidate) => candidate.kind === BundleKind.password,
  )
  return {
    secrets,
    vault,
    vaultVersion,
    needsRewrap:
      passwordRow !== undefined &&
      isWeakerThanCurrent(
        BigInt(passwordRow.opslimit),
        BigInt(passwordRow.memlimit),
      ),
  }
}

/** The recovery root of a typed key, long (32 bytes) or short (a seed). */
function recoveryRoot(sodium: Sodium, text: string) {
  const parsed = parseRecoveryKey(text)
  return parsed.length === 16 ? expandRecoverySeed(sodium, parsed) : parsed
}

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

/** The next vault version, sealed with the same vault key. */
export function sealNextVault(
  sodium: Sodium,
  secrets: BundleSecrets,
  currentVersion: bigint,
  contents: UnlockedAccount['vault'],
): WireVault {
  const version = currentVersion + 1n
  const sealed = sealVault(
    sodium,
    secrets.vaultKey,
    {
      userId: secrets.userId,
      keyVersion: secrets.keyVersion,
      vaultVersion: version,
    },
    JSON.stringify(contents),
  )
  return {
    version: version.toString(),
    nonce: toBase64(sodium, sealed.nonce),
    ciphertext: toBase64(sodium, sealed.ciphertext),
  }
}

/** Serialises the secrets for keeping them on this device (4.7). */
export function encodeSecrets(secrets: BundleSecrets): Uint8Array {
  return encode(bundlePlainSchema, { ...secrets })
}

/**
 * Opens the account with secrets kept on this device (4.7): they must still
 * belong to this user's current, certified public keys and key version, and
 * the vault is authenticated and checked against the checkpoint exactly as
 * when unlocking with the password.
 */
export function unlockWithHeldSecrets(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  bytes: Uint8Array,
  checkpoint: Checkpoint,
): UnlockedAccount {
  const secrets = decodeHeldSecrets(sodium, authUserId, wire, bytes)
  if (secrets.keyVersion < checkpoint.keyVersion)
    throw new CryptoFormatError('key version rolled back')
  const { vault, vaultVersion } = openAccountVault(
    sodium,
    secrets,
    wire,
    checkpoint,
  )
  return { secrets, vault, vaultVersion, needsRewrap: false }
}

function decodeHeldSecrets(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  bytes: Uint8Array,
): BundleSecrets {
  const secrets = decode(bundlePlainSchema, bytes) as unknown as BundleSecrets
  return matchSecrets(sodium, authUserId, wire, secrets)
}

/** Refuses secrets that are not this user's current, certified keys. */
function matchSecrets(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  secrets: BundleSecrets,
): BundleSecrets {
  const userId = accountId(sodium, authUserId)
  const keys = checkPublicKeys(sodium, userId, wire)
  const derived = accountKeys(
    sodium,
    secrets.signingSeed,
    secrets.receivingSecretKey,
  )
  if (
    !equalBytes(secrets.userId, userId) ||
    secrets.keyVersion !== keys.keyVersion ||
    !equalBytes(derived.signingPublicKey, keys.signingPublicKey) ||
    !equalBytes(derived.receivingPublicKey, keys.receivingPublicKey)
  )
    throw new CryptoFormatError('kept keys no longer match the account')
  return secrets
}

/**
 * Reads the vault again with the secrets already open in this tab (before
 * changing it): the keys must still be this user's current ones, and the
 * vault is authenticated and checked against the checkpoint.
 */
export function readVault(
  sodium: Sodium,
  authUserId: string,
  wire: WireAccount,
  secrets: BundleSecrets,
  checkpoint: Checkpoint,
): { vault: UnlockedAccount['vault']; vaultVersion: bigint } {
  matchSecrets(sodium, authUserId, wire, secrets)
  return openAccountVault(sodium, secrets, wire, checkpoint)
}

/** This account's signing key fingerprint, for showing to the user. */
export function ownFingerprint(sodium: Sodium, wire: WireAccount): Uint8Array {
  return fingerprint(
    sodium,
    KeyKind.signing,
    fromBase64(sodium, wire.signingPublicKey, 32),
  )
}

// Passkey unlock (docs/e2ee-design.md 2.6): the account secrets wrapped by
// a key derived from a passkey's PRF output, one row per passkey.

/** The PRF input: the same for every passkey of this app. */
export function passkeyPrfSalt(sodium: Sodium): Uint8Array {
  return sodium.crypto_generichash(
    32,
    new TextEncoder().encode('shizuku86-home passkey prf v1'),
    null,
  )
}

export interface WirePasskeyUnlock {
  keyVersion: string
  nonce: string
  ciphertext: string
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
  const nonce = sodium.randombytes_buf(24)
  const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
    encodeSecrets(secrets),
    passkeyAd(sodium, secrets.userId, credentialId, secrets.keyVersion),
    null,
    nonce,
    passkeyKey(sodium, prf),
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
    bytes = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      fromBase64(sodium, row.ciphertext),
      passkeyAd(
        sodium,
        accountId(sodium, authUserId),
        credentialId,
        BigInt(row.keyVersion),
      ),
      fromBase64(sodium, row.nonce, 24),
      passkeyKey(sodium, prf),
    )
  } catch {
    throw new CryptoFormatError('decryption failed')
  }
  return unlockWithHeldSecrets(sodium, authUserId, wire, bytes, checkpoint)
}
