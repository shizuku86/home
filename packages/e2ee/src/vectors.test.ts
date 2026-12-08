import { readFileSync, writeFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { accountId } from './account'
import { encode } from './canonical'
import type { Record, Schema } from './canonical'
import {
  acceptAudienceKey,
  grantAudienceKey,
  openExport,
  sealBundleWithPasswordFixed,
  sealBundleWithRecoveryFixed,
  sealExportFixed,
  sealVaultFixed,
} from './envelope'
import {
  KDF_CONTEXTS,
  deriveLoginSecrets,
  accountKeys,
  deriveSubkey,
  derivePasswordKey,
  fingerprint,
  formatRecoveryKey,
  inviteProof,
  safetyNumber,
  signCanonical,
} from './keys'
import type { KdfPurpose } from './keys'
import type { AudienceStatement } from './audience-statement'
import * as schemas from './schemas'
import { loadSodium } from './sodium'
import type { Sodium } from './sodium'

// Fixed test vectors (docs/e2ee-design.md appendix A, stage 1). The file is
// the contract a future iOS client must reproduce byte for byte. Regenerate
// only on a deliberate format change (with a new purpose version):
//   UPDATE_VECTORS=1 pnpm exec vitest run packages/e2ee/src/vectors.test.ts
// Encryption here uses fixed nonces and salts, which real code never does.

const file = new URL('../vectors/v1.json', import.meta.url)
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')
const fill = (length: number, byte: number) => new Uint8Array(length).fill(byte)

let sodium: Sodium
beforeAll(async () => {
  sodium = await loadSodium()
})

function serialise(value: unknown): unknown {
  if (value instanceof Uint8Array) return hex(value)
  if (typeof value === 'bigint') return value.toString()
  if (Array.isArray(value)) return value.map(serialise)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, serialise(v)]),
    )
  return value
}

const id = (n: number) => fill(16, n)
const b32 = (n: number) => fill(32, n)

const samples: [Schema, Record][] = [
  [schemas.userIdSchema, { authUserId: 'abcDEF0123456789abcDEF0123456789' }],
  [schemas.fingerprintSchema, { kind: 1, publicKey: b32(1) }],
  [
    schemas.userKeySchema,
    {
      userId: id(1),
      keyVersion: 1n,
      signingPublicKey: b32(2),
      receivingPublicKey: b32(3),
      createdAt: 1_800_000_000n,
    },
  ],
  [
    schemas.inviteSchema,
    {
      inviteId: id(1),
      inviterSigningPublicKey: b32(2),
      inviteeUserId: id(3),
      inviteeKeyVersion: 1n,
      inviteeSigningPublicKey: b32(4),
      inviteeReceivingPublicKey: b32(5),
    },
  ],
  [
    schemas.audienceSchema,
    {
      audienceId: id(1),
      ownerId: id(2),
      ownerSigningFingerprint: b32(3),
      version: 4n,
      writeEpoch: 2n,
      readableEpochs: [2n, 1n],
      members: [
        {
          userId: id(5),
          signingFingerprint: b32(5),
          receivingFingerprint: b32(6),
        },
        {
          userId: id(4),
          signingFingerprint: b32(4),
          receivingFingerprint: b32(7),
        },
      ],
    },
  ],
  [
    schemas.audienceKeySchema,
    {
      audienceId: id(1),
      ownerId: id(2),
      ownerSigningFingerprint: b32(3),
      epoch: 2n,
      recipientId: id(4),
      recipientReceivingFingerprint: b32(5),
      wrappedKeyHash: b32(6),
    },
  ],
  [
    schemas.audienceKeyPlainSchema,
    { audienceId: id(1), epoch: 2n, audienceKey: b32(3) },
  ],
  [
    schemas.itemWrapSchema,
    {
      itemId: id(1),
      ownerId: id(2),
      kind: 1,
      state: 1,
      audienceId: id(3),
      epoch: 2n,
      version: 5n,
      contentId: id(4),
    },
  ],
  [
    schemas.itemContentSchema,
    { itemId: id(1), ownerId: id(2), kind: 1, state: 2, contentId: id(4) },
  ],
  [
    schemas.itemRowSchema,
    {
      itemId: id(1),
      ownerId: id(2),
      kind: 3,
      state: 1,
      audienceId: id(3),
      epoch: 2n,
      version: 5n,
      contentId: id(4),
      wrapNonce: fill(24, 5),
      wrappedDataKey: fill(48, 6),
      contentNonce: fill(24, 7),
      contentHash: b32(8),
    },
  ],
  [
    schemas.indexHeaderSchema,
    { ownerId: id(1), audienceId: id(2), epoch: 3n, indexVersion: 4n },
  ],
  [
    schemas.indexBodySchema,
    {
      entries: [
        { itemId: id(2), itemVersion: 1n, state: 2, rowHash: b32(2) },
        { itemId: id(1), itemVersion: 3n, state: 1, rowHash: b32(1) },
      ],
    },
  ],
  [
    schemas.indexSignatureSchema,
    {
      ownerId: id(1),
      audienceId: id(2),
      epoch: 3n,
      indexVersion: 4n,
      bodyHash: b32(5),
    },
  ],
  [
    schemas.revokeSchema,
    {
      userId: id(1),
      revoked: [
        { kind: 2, fingerprint: b32(2) },
        { kind: 1, fingerprint: b32(1) },
      ],
      createdAt: 1_800_000_000n,
    },
  ],
  [
    schemas.keySwitchSchema,
    {
      userId: id(1),
      oldSigningFingerprint: b32(2),
      newKeyVersion: 2n,
      newSigningFingerprint: b32(3),
      newReceivingFingerprint: b32(4),
      createdAt: 1_800_000_000n,
    },
  ],
  [
    schemas.bundlePlainSchema,
    {
      userId: id(1),
      keyVersion: 1n,
      signingSeed: b32(2),
      receivingSecretKey: b32(3),
      vaultKey: b32(4),
    },
  ],
  [
    schemas.bundleSchema,
    {
      userId: id(1),
      keyVersion: 1n,
      kind: 1,
      kdf: 1,
      opslimit: 3n,
      memlimit: 67_108_864n,
      salt: fill(16, 5),
    },
  ],
  [schemas.vaultSchema, { userId: id(1), keyVersion: 1n, vaultVersion: 9n }],
  [
    schemas.exportSchema,
    {
      userId: id(1),
      createdAt: 1_800_000_000n,
      opslimit: 3n,
      memlimit: 67_108_864n,
      salt: fill(16, 5),
    },
  ],
]

function inviteFields(): Record {
  const found = samples.find(([schema]) => schema === schemas.inviteSchema)
  if (!found) throw new Error('invite sample missing')
  return found[1]
}

function buildVectors() {
  const signing = sodium.crypto_sign_seed_keypair(b32(0x11))
  const member = sodium.crypto_box_seed_keypair(b32(0x22))
  const secrets = {
    userId: id(1),
    keyVersion: 1n,
    signingSeed: b32(0x11),
    receivingSecretKey: b32(0x33),
    vaultKey: b32(0x44),
  }
  const keys = accountKeys(
    sodium,
    secrets.signingSeed,
    secrets.receivingSecretKey,
  )
  const fpA = fingerprint(sodium, 1, keys.signingPublicKey)
  const fpB = fingerprint(
    sodium,
    1,
    sodium.crypto_sign_seed_keypair(b32(0x12)).publicKey,
  )
  const certificate = {
    userId: id(1),
    keyVersion: 1n,
    signingPublicKey: keys.signingPublicKey,
    receivingPublicKey: keys.receivingPublicKey,
    createdAt: 1_800_000_000n,
  }
  return {
    note: 'docs/e2ee-design.md appendix A. Byte strings are hex, u64 values are decimal strings.',
    canonical: samples.map(([schema, record]) => ({
      purpose: schema.purpose,
      input: serialise(record),
      encoding: hex(encode(schema, record)),
    })),
    accountId: {
      authUserId: 'abcDEF0123456789abcDEF0123456789',
      id: hex(accountId(sodium, 'abcDEF0123456789abcDEF0123456789')),
    },
    fingerprints: {
      signingPublicKey: hex(keys.signingPublicKey),
      signing: hex(fpA),
      receivingPublicKey: hex(keys.receivingPublicKey),
      receiving: hex(fingerprint(sodium, 2, keys.receivingPublicKey)),
      other: hex(fpB),
      safetyNumber: safetyNumber(fpA, fpB),
    },
    passwordKey: {
      password: 'é pass phrase ',
      salt: hex(fill(16, 5)),
      opslimit: '2',
      memlimit: String(32 * 1024 * 1024),
      key: hex(
        derivePasswordKey(
          sodium,
          'é pass phrase ',
          fill(16, 5),
          2n,
          32n * 1024n * 1024n,
        ),
      ),
    },
    subkeys: {
      master: hex(b32(0x55)),
      keys: Object.fromEntries(
        Object.keys(KDF_CONTEXTS).map((purpose) => [
          KDF_CONTEXTS[purpose as KdfPurpose],
          hex(deriveSubkey(sodium, b32(0x55), purpose as KdfPurpose)),
        ]),
      ),
    },
    loginSecrets: {
      email: ' Owner@Example.invalid ',
      password: 'é pass phrase ',
      ...deriveLoginSecrets(
        sodium,
        ' Owner@Example.invalid ',
        'é pass phrase ',
      ),
    },
    recoveryKey: {
      key: hex(b32(0xa5)),
      text: formatRecoveryKey(b32(0xa5)),
    },
    userKeySignature: {
      signingSeed: hex(b32(0x11)),
      certificate: serialise(certificate),
      signature: hex(
        signCanonical(
          sodium,
          schemas.userKeySchema,
          certificate,
          keys.signingSecretKey,
        ),
      ),
    },
    inviteProof: {
      secret: hex(b32(0x66)),
      fields: serialise(inviteFields()),
      proof: hex(inviteProof(sodium, b32(0x66), inviteFields())),
    },
    bundle: {
      secrets: serialise(secrets),
      password: 'pass phrase',
      passwordRow: serialise(
        sealBundleWithPasswordFixed(sodium, secrets, 'pass phrase', {
          salt: fill(16, 7),
          nonce: fill(24, 8),
        }),
      ),
      recoveryKey: hex(b32(0x77)),
      recoveryRow: serialise(
        sealBundleWithRecoveryFixed(sodium, secrets, b32(0x77), {
          nonce: fill(24, 9),
        }),
      ),
    },
    vault: {
      vaultKey: hex(secrets.vaultKey),
      header: { userId: hex(id(1)), keyVersion: '1', vaultVersion: '9' },
      json: '{"schema":1}',
      sealed: serialise(
        sealVaultFixed(
          sodium,
          secrets.vaultKey,
          { userId: id(1), keyVersion: 1n, vaultVersion: 9n },
          '{"schema":1}',
          { nonce: fill(24, 10) },
        ),
      ),
    },
    export: {
      password: 'pass phrase',
      json: '{"books":[]}',
      file: hex(
        sealExportFixed(
          sodium,
          'pass phrase',
          { userId: id(1), createdAt: 1_800_000_000n },
          '{"books":[]}',
          { salt: fill(16, 11), nonce: fill(24, 12) },
        ),
      ),
    },
    audienceKey: (() => {
      const grant = {
        audienceId: id(1),
        ownerId: id(2),
        ownerSigningPublicKey: signing.publicKey,
        epoch: 3n,
        recipientId: id(4),
        recipientReceivingPublicKey: member.publicKey,
      }
      const handOver = grantAudienceKey(
        sodium,
        grant,
        b32(0x88),
        signing.privateKey,
      )
      return {
        ownerSigningSeed: hex(b32(0x11)),
        recipientBoxSeed: hex(b32(0x22)),
        grant: serialise(grant),
        audienceKey: hex(b32(0x88)),
        // The sealed box is randomised; this one was made once and must open.
        wrapped: hex(handOver.wrapped),
        signature: hex(handOver.signature),
      }
    })(),
  }
}

describe('test vectors', () => {
  it('match the committed file', () => {
    const fresh = buildVectors()
    if (process.env.UPDATE_VECTORS) {
      writeFileSync(file, `${JSON.stringify(fresh, null, 2)}\n`)
      return
    }
    const stored = JSON.parse(readFileSync(file, 'utf8'))
    // The sealed box differs on every run, so compare it by opening the
    // stored one instead.
    const { audienceKey: storedGrant, ...storedRest } = stored
    const { audienceKey: freshGrant, ...freshRest } = fresh
    expect(freshRest).toEqual(storedRest)
    expect(freshGrant.signature).not.toBe('')
    const member = sodium.crypto_box_seed_keypair(b32(0x22))
    const signing = sodium.crypto_sign_seed_keypair(b32(0x11))
    const grant = {
      audienceId: id(1),
      ownerId: id(2),
      ownerSigningPublicKey: signing.publicKey,
      epoch: 3n,
      recipientId: id(4),
      recipientReceivingPublicKey: member.publicKey,
    }
    const signedStatement = (statement: AudienceStatement) => ({
      statement,
      signature: signCanonical(
        sodium,
        schemas.audienceSchema,
        { ...statement },
        signing.privateKey,
      ),
      minVersion: 1n,
    })
    expect(
      hex(
        acceptAudienceKey(
          sodium,
          grant,
          {
            wrapped: Buffer.from(storedGrant.wrapped, 'hex'),
            signature: Buffer.from(storedGrant.signature, 'hex'),
          },
          member.privateKey,
          signedStatement({
            audienceId: grant.audienceId,
            ownerId: grant.ownerId,
            ownerSigningFingerprint: fingerprint(sodium, 1, signing.publicKey),
            version: 1n,
            writeEpoch: 3n,
            readableEpochs: [3n],
            members: [
              {
                userId: grant.recipientId,
                signingFingerprint: b32(0),
                receivingFingerprint: fingerprint(sodium, 2, member.publicKey),
              },
            ],
          }),
        ),
      ),
    ).toBe(storedGrant.audienceKey)
  })

  it('opens the stored export file', () => {
    const stored = JSON.parse(readFileSync(file, 'utf8'))
    expect(
      openExport(
        sodium,
        stored.export.password,
        Buffer.from(stored.export.file, 'hex'),
      ).json,
    ).toBe(stored.export.json)
  })
})
