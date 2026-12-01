import { beforeAll, describe, expect, it } from 'vitest'
import {
  acceptAudienceKey,
  grantAudienceKey,
  openBundle,
  openExport,
  openVault,
  sealBundleWithPassword,
  sealBundleWithRecovery,
  sealExport,
  sealVault,
} from './envelope'
import type { BundleRow, BundleSecrets } from './envelope'
import { accountKeys } from './keys'
import { BundleKind, KdfAlgorithm } from './schemas'
import { CryptoFormatError, loadSodium } from './sodium'
import type { Sodium } from './sodium'

let sodium: Sodium
let secrets: BundleSecrets
let expectation: Parameters<typeof openBundle>[3]
let passwordRow: BundleRow
let recoveryRow: BundleRow
const recoveryKey = new Uint8Array(32).fill(0x42)

beforeAll(async () => {
  sodium = await loadSodium()
  secrets = {
    userId: new Uint8Array(16).fill(1),
    keyVersion: 3n,
    signingSeed: new Uint8Array(32).fill(2),
    receivingSecretKey: new Uint8Array(32).fill(3),
    vaultKey: new Uint8Array(32).fill(4),
  }
  const keys = accountKeys(
    sodium,
    secrets.signingSeed,
    secrets.receivingSecretKey,
  )
  expectation = {
    userId: secrets.userId,
    minKeyVersion: 3n,
    signingPublicKey: keys.signingPublicKey,
    receivingPublicKey: keys.receivingPublicKey,
  }
  passwordRow = sealBundleWithPassword(sodium, secrets, 'pass phrase')
  recoveryRow = sealBundleWithRecovery(sodium, secrets, recoveryKey)
})

describe('key bundle', () => {
  it('opens with the password and with the recovery key', () => {
    expect(
      openBundle(sodium, passwordRow, { password: 'pass phrase' }, expectation),
    ).toEqual(secrets)
    expect(
      openBundle(sodium, recoveryRow, { recoveryKey }, expectation),
    ).toEqual(secrets)
  })

  it('records the settings and kind in the row', () => {
    expect(passwordRow).toMatchObject({
      kind: BundleKind.password,
      kdf: KdfAlgorithm.argon2id13,
      opslimit: 3n,
      memlimit: 64n * 1024n * 1024n,
    })
    expect(passwordRow.salt.length).toBe(16)
    expect(recoveryRow).toMatchObject({
      kind: BundleKind.recovery,
      kdf: KdfAlgorithm.none,
      opslimit: 0n,
      memlimit: 0n,
      salt: new Uint8Array(16),
    })
  })

  it('fails with a wrong password or recovery key', () => {
    expect(() =>
      openBundle(sodium, passwordRow, { password: 'pass phrasE' }, expectation),
    ).toThrow(/decryption failed/)
    expect(() =>
      openBundle(
        sodium,
        recoveryRow,
        { recoveryKey: new Uint8Array(32) },
        expectation,
      ),
    ).toThrow(/decryption failed/)
  })

  it.each([
    ['user', { userId: new Uint8Array(16).fill(9) }, /another user/],
    ['key version', { keyVersion: 4n }, /decryption failed/],
    ['salt', { salt: new Uint8Array(16).fill(5) }, /decryption failed/],
    ['opslimit', { opslimit: 4n }, /decryption failed/],
    ['kind', { kind: BundleKind.recovery }, /not a password bundle/],
  ])('rejects a password row with a swapped %s', (_, change, error) => {
    expect(() =>
      openBundle(
        sodium,
        { ...passwordRow, ...change },
        { password: 'pass phrase' },
        expectation,
      ),
    ).toThrow(error)
  })

  it.each([
    ['too weak', { opslimit: 1n }],
    ['too heavy', { memlimit: 1024n * 1024n * 1024n }],
  ])('refuses %s KDF settings before running Argon2id', (_, change) => {
    const started = performance.now()
    expect(() =>
      openBundle(
        sodium,
        { ...passwordRow, ...change },
        { password: 'pass phrase' },
        expectation,
      ),
    ).toThrow(/out of range/)
    expect(performance.now() - started).toBeLessThan(50)
  })

  it.each([
    ['a KDF', { kdf: KdfAlgorithm.argon2id13 }],
    ['settings', { opslimit: 2n }],
    ['a salt', { salt: new Uint8Array(16).fill(1) }],
    ['the password kind', { kind: BundleKind.password }],
  ])('rejects a recovery row with %s', (_, change) => {
    expect(() =>
      openBundle(
        sodium,
        { ...recoveryRow, ...change },
        { recoveryKey },
        expectation,
      ),
    ).toThrow(/not a recovery bundle/)
  })

  it('rejects an older key version than the device has seen', () => {
    expect(() =>
      openBundle(
        sodium,
        recoveryRow,
        { recoveryKey },
        {
          ...expectation,
          minKeyVersion: 4n,
        },
      ),
    ).toThrow(/rolled back/)
  })

  it('rejects secrets that do not match the published public keys', () => {
    expect(() =>
      openBundle(
        sodium,
        recoveryRow,
        { recoveryKey },
        {
          ...expectation,
          receivingPublicKey: new Uint8Array(32),
        },
      ),
    ).toThrow(/public keys/)
  })
})

describe('vault', () => {
  const header = {
    userId: new Uint8Array(16).fill(1),
    keyVersion: 3n,
    vaultVersion: 7n,
  }
  const vaultKey = new Uint8Array(32).fill(4)

  it('round-trips and is bound to its header', () => {
    const sealed = sealVault(sodium, vaultKey, header, '{"schema":1}')
    expect(openVault(sodium, vaultKey, header, sealed, 7n)).toBe('{"schema":1}')
    expect(() =>
      openVault(sodium, vaultKey, { ...header, vaultVersion: 8n }, sealed, 7n),
    ).toThrow(/decryption failed/)
    expect(() => openVault(sodium, vaultKey, header, sealed, 8n)).toThrow(
      /rolled back/,
    )
  })
})

describe('encrypted export', () => {
  const header = {
    userId: new Uint8Array(16).fill(1),
    createdAt: 1_800_000_000n,
  }

  it('round-trips with the password', () => {
    const file = sealExport(sodium, 'pass phrase', header, '{"books":[]}')
    expect(openExport(sodium, 'pass phrase', file)).toEqual({
      ...header,
      json: '{"books":[]}',
    })
    expect(() => openExport(sodium, 'wrong', file)).toThrow(/decryption failed/)
  })

  it('rejects files with a changed header or other magic', () => {
    const file = sealExport(sodium, 'pass phrase', header, '{}')
    const changed = file.slice()
    const userIdEnd = 8 + 4 + 4 + 19 + 4 + 15 // last byte of the user ID
    changed[userIdEnd] = (changed[userIdEnd] ?? 0) ^ 1
    expect(() => openExport(sodium, 'pass phrase', changed)).toThrow(
      CryptoFormatError,
    )
    const magic = file.slice()
    magic[0] = 0
    expect(() => openExport(sodium, 'pass phrase', magic)).toThrow(
      /not an export file/,
    )
  })
})

describe('audience key hand-over', () => {
  it('lets only the named recipient accept, and binds audience and epoch', () => {
    const owner = sodium.crypto_sign_seed_keypair(new Uint8Array(32).fill(1))
    const member = sodium.crypto_box_seed_keypair(new Uint8Array(32).fill(2))
    const grant = {
      audienceId: new Uint8Array(16).fill(3),
      ownerId: new Uint8Array(16).fill(4),
      ownerSigningPublicKey: owner.publicKey,
      epoch: 5n,
      recipientId: new Uint8Array(16).fill(6),
      recipientReceivingPublicKey: member.publicKey,
    }
    const audienceKey = new Uint8Array(32).fill(7)
    const handOver = grantAudienceKey(
      sodium,
      grant,
      audienceKey,
      owner.privateKey,
    )
    expect(
      acceptAudienceKey(sodium, grant, handOver, member.privateKey),
    ).toEqual(audienceKey)

    expect(() =>
      acceptAudienceKey(
        sodium,
        { ...grant, epoch: 6n },
        handOver,
        member.privateKey,
      ),
    ).toThrow(/signature/)
    const forger = sodium.crypto_sign_seed_keypair(new Uint8Array(32).fill(9))
    const forged = grantAudienceKey(
      sodium,
      grant,
      audienceKey,
      forger.privateKey,
    )
    expect(() =>
      acceptAudienceKey(sodium, grant, forged, member.privateKey),
    ).toThrow(/signature/)
    const other = sodium.crypto_box_seed_keypair(new Uint8Array(32).fill(8))
    expect(() =>
      acceptAudienceKey(sodium, grant, handOver, other.privateKey),
    ).toThrow(/cannot be opened/)
  })
})
