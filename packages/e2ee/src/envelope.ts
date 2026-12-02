import { decode, encode } from './canonical'
import {
  PASSWORD_KDF,
  accountKeys,
  checkPasswordKdf,
  deriveSubkey,
  derivePasswordKey,
  fingerprint,
} from './keys'
import {
  BundleKind,
  KdfAlgorithm,
  KeyKind,
  audienceKeyPlainSchema,
  audienceSchema,
  audienceKeySchema,
  bundlePlainSchema,
  bundleSchema,
  exportSchema,
  vaultSchema,
} from './schemas'
import { CryptoFormatError, concatBytes, equalBytes } from './sodium'
import type { Sodium } from './sodium'

// Wrapping formats of docs/e2ee-design.md appendix A.4, and the audience key
// hand-over of A.2. All use XChaCha20-Poly1305 with a fresh 24-byte nonce.
// The public functions always draw a fresh nonce and salt. The `…Fixed`
// variants take them as arguments for the test vectors only; they are not
// exported from the package (src/index.ts).

const ZERO_SALT = new Uint8Array(16)

function aeadEncrypt(
  sodium: Sodium,
  key: Uint8Array,
  plaintext: Uint8Array,
  ad: Uint8Array,
  nonce?: Uint8Array,
) {
  const n =
    nonce ??
    sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES)
  if (n.length !== 24) throw new CryptoFormatError('nonce must be 24 bytes')
  return {
    nonce: n,
    ciphertext: sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plaintext,
      ad,
      null,
      n,
      key,
    ),
  }
}

function aeadDecrypt(
  sodium: Sodium,
  key: Uint8Array,
  ciphertext: Uint8Array,
  ad: Uint8Array,
  nonce: Uint8Array,
): Uint8Array {
  if (nonce.length !== 24) throw new CryptoFormatError('nonce must be 24 bytes')
  try {
    return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      ciphertext,
      ad,
      nonce,
      key,
    )
  } catch {
    throw new CryptoFormatError('decryption failed')
  }
}

// ---- Key bundle -------------------------------------------------------------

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

function bundleAd(row: Omit<BundleRow, 'nonce' | 'ciphertext'>) {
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

function bundlePlain(secrets: BundleSecrets) {
  return encode(bundlePlainSchema, { ...secrets })
}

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
  const wrapKey = deriveSubkey(
    sodium,
    derivePasswordKey(sodium, password, salt, header.opslimit, header.memlimit),
    'bundlePassword',
  )
  const sealed = aeadEncrypt(
    sodium,
    wrapKey,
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
    wrapKey = deriveSubkey(
      sodium,
      derivePasswordKey(
        sodium,
        credential.password,
        row.salt,
        row.opslimit,
        row.memlimit,
      ),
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

// ---- Vault -------------------------------------------------------------------

export interface VaultHeader {
  userId: Uint8Array
  keyVersion: bigint
  vaultVersion: bigint
}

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
    new TextEncoder().encode(json),
    encode(vaultSchema, { ...header }),
    options.nonce,
  )
}

export interface OpenVaultExpectation {
  /** The signed-in user. */
  userId: Uint8Array
  /** The newest key version this device has seen. */
  minKeyVersion: bigint
  /** This device's checkpoint of the vault version (8.5). */
  minVaultVersion: bigint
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
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(
    plain,
  )
}

// ---- Encrypted export ----------------------------------------------------------

const EXPORT_MAGIC = new TextEncoder().encode('S86EXP1\n')

export function sealExportFixed(
  sodium: Sodium,
  password: string,
  header: { userId: Uint8Array; createdAt: bigint },
  json: string,
  options: { salt?: Uint8Array; nonce?: Uint8Array } = {},
): Uint8Array {
  const salt = options.salt ?? sodium.randombytes_buf(16)
  const headerBytes = encode(exportSchema, {
    ...header,
    opslimit: PASSWORD_KDF.opslimit,
    memlimit: PASSWORD_KDF.memlimit,
    salt,
  })
  const key = deriveSubkey(
    sodium,
    derivePasswordKey(
      sodium,
      password,
      salt,
      PASSWORD_KDF.opslimit,
      PASSWORD_KDF.memlimit,
    ),
    'export',
  )
  const sealed = aeadEncrypt(
    sodium,
    key,
    new TextEncoder().encode(json),
    headerBytes,
    options.nonce,
  )
  const length = new Uint8Array(4)
  new DataView(length.buffer).setUint32(0, headerBytes.length)
  return concatBytes(
    EXPORT_MAGIC,
    length,
    headerBytes,
    sealed.nonce,
    sealed.ciphertext,
  )
}

export function openExport(
  sodium: Sodium,
  password: string,
  file: Uint8Array,
): { userId: Uint8Array; createdAt: bigint; json: string } {
  const fail = (message: string): never => {
    throw new CryptoFormatError(message)
  }
  if (
    file.length < EXPORT_MAGIC.length + 4 ||
    !equalBytes(file.subarray(0, EXPORT_MAGIC.length), EXPORT_MAGIC)
  )
    fail('not an export file')
  let offset = EXPORT_MAGIC.length
  const headerLength = new DataView(
    file.buffer,
    file.byteOffset + offset,
    4,
  ).getUint32(0)
  offset += 4
  if (offset + headerLength + 24 > file.length) fail('export file truncated')
  const headerBytes = file.slice(offset, offset + headerLength)
  offset += headerLength
  const header = decode(exportSchema, headerBytes) as {
    userId: Uint8Array
    createdAt: bigint
    opslimit: bigint
    memlimit: bigint
    salt: Uint8Array
  }
  // Settings are checked before Argon2id runs (A.3).
  checkPasswordKdf(header.opslimit, header.memlimit)
  const nonce = file.slice(offset, offset + 24)
  const ciphertext = file.slice(offset + 24)
  const key = deriveSubkey(
    sodium,
    derivePasswordKey(
      sodium,
      password,
      header.salt,
      header.opslimit,
      header.memlimit,
    ),
    'export',
  )
  const plain = aeadDecrypt(sodium, key, ciphertext, headerBytes, nonce)
  return {
    userId: header.userId,
    createdAt: header.createdAt,
    json: new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(
      plain,
    ),
  }
}

// ---- Audience key hand-over ----------------------------------------------------

export interface AudienceKeyGrant {
  audienceId: Uint8Array
  ownerId: Uint8Array
  ownerSigningPublicKey: Uint8Array
  epoch: bigint
  recipientId: Uint8Array
  recipientReceivingPublicKey: Uint8Array
}

function grantRecord(
  sodium: Sodium,
  grant: AudienceKeyGrant,
  wrapped: Uint8Array,
) {
  return {
    audienceId: grant.audienceId,
    ownerId: grant.ownerId,
    ownerSigningFingerprint: fingerprint(
      sodium,
      KeyKind.signing,
      grant.ownerSigningPublicKey,
    ),
    epoch: grant.epoch,
    recipientId: grant.recipientId,
    recipientReceivingFingerprint: fingerprint(
      sodium,
      KeyKind.receiving,
      grant.recipientReceivingPublicKey,
    ),
    wrappedKeyHash: sodium.crypto_generichash(32, wrapped, null),
  }
}

/** The owner wraps an audience key for one member and signs the hand-over (4.4). */
export function grantAudienceKey(
  sodium: Sodium,
  grant: AudienceKeyGrant,
  audienceKey: Uint8Array,
  ownerSigningSecretKey: Uint8Array,
) {
  const wrapped = sodium.crypto_box_seal(
    encode(audienceKeyPlainSchema, {
      audienceId: grant.audienceId,
      epoch: grant.epoch,
      audienceKey,
    }),
    grant.recipientReceivingPublicKey,
  )
  const signature = sodium.crypto_sign_detached(
    encode(audienceKeySchema, grantRecord(sodium, grant, wrapped)),
    ownerSigningSecretKey,
  )
  return { wrapped, signature }
}

/** An audience statement (A.2 `audience`) as decoded. */
export interface AudienceStatement {
  audienceId: Uint8Array
  ownerId: Uint8Array
  ownerSigningFingerprint: Uint8Array
  version: bigint
  writeEpoch: bigint
  readableEpochs: readonly bigint[]
  members: readonly {
    userId: Uint8Array
    signingFingerprint: Uint8Array
    receivingFingerprint: Uint8Array
  }[]
}

/**
 * Checks an audience statement's signature with the owner's pinned signing
 * key, that it names that key, and that it is not older than this device's
 * checkpoint (8.5). `acceptAudienceKey` runs this itself.
 */
export function verifyAudienceStatement(
  sodium: Sodium,
  statement: AudienceStatement,
  signature: Uint8Array,
  ownerSigningPublicKey: Uint8Array,
  minVersion: bigint,
): AudienceStatement {
  if (
    !equalBytes(
      statement.ownerSigningFingerprint,
      fingerprint(sodium, KeyKind.signing, ownerSigningPublicKey),
    )
  )
    throw new CryptoFormatError('statement names another owner key')
  if (
    signature.length !== 64 ||
    !sodium.crypto_sign_verify_detached(
      signature,
      encode(audienceSchema, { ...statement }),
      ownerSigningPublicKey,
    )
  )
    throw new CryptoFormatError('audience statement signature invalid')
  if (statement.version < minVersion)
    throw new CryptoFormatError('audience statement rolled back')
  if (!statement.readableEpochs.includes(statement.writeEpoch))
    throw new CryptoFormatError('write epoch is not readable')
  return statement
}

/** The current audience statement as served, with the owner's signature. */
export interface SignedAudienceStatement {
  statement: AudienceStatement
  signature: Uint8Array
  /** This device's checkpoint of the statement version (8.5). */
  minVersion: bigint
}

/**
 * The member accepts an audience key only if the current statement, verified
 * here with the owner's pinned key (`grant.ownerSigningPublicKey`), lists
 * them with this receiving key and the epoch is readable; then it checks the
 * owner's signature on the hand-over, opens the sealed box and checks that it
 * names the same audience and epoch.
 */
export function acceptAudienceKey(
  sodium: Sodium,
  grant: AudienceKeyGrant,
  handOver: { wrapped: Uint8Array; signature: Uint8Array },
  recipientReceivingSecretKey: Uint8Array,
  current: SignedAudienceStatement,
): Uint8Array {
  const statement = verifyAudienceStatement(
    sodium,
    current.statement,
    current.signature,
    grant.ownerSigningPublicKey,
    current.minVersion,
  )
  if (
    !equalBytes(statement.audienceId, grant.audienceId) ||
    !equalBytes(statement.ownerId, grant.ownerId) ||
    !equalBytes(
      statement.ownerSigningFingerprint,
      fingerprint(sodium, KeyKind.signing, grant.ownerSigningPublicKey),
    )
  )
    throw new CryptoFormatError('hand-over does not match the audience')
  if (!statement.readableEpochs.includes(grant.epoch))
    throw new CryptoFormatError('epoch is not readable in the audience')
  const receivingFingerprint = fingerprint(
    sodium,
    KeyKind.receiving,
    grant.recipientReceivingPublicKey,
  )
  if (
    !statement.members.some(
      (member) =>
        equalBytes(member.userId, grant.recipientId) &&
        equalBytes(member.receivingFingerprint, receivingFingerprint),
    )
  )
    throw new CryptoFormatError('recipient is not a member of the audience')
  const signed = encode(
    audienceKeySchema,
    grantRecord(sodium, grant, handOver.wrapped),
  )
  if (
    handOver.signature.length !== 64 ||
    !sodium.crypto_sign_verify_detached(
      handOver.signature,
      signed,
      grant.ownerSigningPublicKey,
    )
  )
    throw new CryptoFormatError('audience key signature invalid')
  let plain: Uint8Array
  try {
    plain = sodium.crypto_box_seal_open(
      handOver.wrapped,
      grant.recipientReceivingPublicKey,
      recipientReceivingSecretKey,
    )
  } catch {
    throw new CryptoFormatError('audience key cannot be opened')
  }
  const inner = decode(audienceKeyPlainSchema, plain) as {
    audienceId: Uint8Array
    epoch: bigint
    audienceKey: Uint8Array
  }
  if (
    !equalBytes(inner.audienceId, grant.audienceId) ||
    inner.epoch !== grant.epoch
  )
    throw new CryptoFormatError('audience key names another audience or epoch')
  return inner.audienceKey
}

// ---- Public sealing (always a fresh nonce and salt) -----------------------------

export function sealBundleWithPassword(
  sodium: Sodium,
  secrets: BundleSecrets,
  password: string,
): BundleRow {
  return sealBundleWithPasswordFixed(sodium, secrets, password)
}

export function sealBundleWithRecovery(
  sodium: Sodium,
  secrets: BundleSecrets,
  recoveryKey: Uint8Array,
): BundleRow {
  return sealBundleWithRecoveryFixed(sodium, secrets, recoveryKey)
}

export function sealVault(
  sodium: Sodium,
  vaultKey: Uint8Array,
  header: VaultHeader,
  json: string,
) {
  return sealVaultFixed(sodium, vaultKey, header, json)
}

export function sealExport(
  sodium: Sodium,
  password: string,
  header: { userId: Uint8Array; createdAt: bigint },
  json: string,
): Uint8Array {
  return sealExportFixed(sodium, password, header, json)
}
