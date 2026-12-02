import { beforeAll, describe, expect, it } from 'vitest'
import {
  KDF_CONTEXTS,
  deriveLoginSecrets,
  PASSWORD_KDF_LIMITS,
  checkPasswordKdf,
  deriveSubkey,
  derivePasswordKey,
  fingerprint,
  expandRecoverySeed,
  formatRecoveryKey,
  formatShortRecoveryKey,
  inviteProof,
  parseRecoveryKey,
  passwordBytes,
  safetyNumber,
  signCanonical,
  verifyCanonical,
  verifyInviteProof,
} from './keys'
import { KeyKind, userKeySchema } from './schemas'
import { CryptoFormatError, loadSodium } from './sodium'
import type { Sodium } from './sodium'

let sodium: Sodium
beforeAll(async () => {
  sodium = await loadSodium()
})

const MiB = 1024n * 1024n

describe('password key', () => {
  it('normalises the password to NFC and keeps spaces', () => {
    expect(passwordBytes(' é ')).toEqual(new TextEncoder().encode(' é '))
  })

  it.each([
    [1n, 64n * MiB],
    [11n, 64n * MiB],
    [3n, 31n * MiB],
    [3n, 257n * MiB],
  ])(
    'rejects opslimit %s / memlimit %s before running Argon2id',
    (ops, mem) => {
      expect(() => checkPasswordKdf(ops, mem)).toThrow(CryptoFormatError)
      expect(() =>
        derivePasswordKey(sodium, 'pw', new Uint8Array(16), ops, mem),
      ).toThrow(CryptoFormatError)
    },
  )

  it('accepts the limits themselves', () => {
    const { opslimit, memlimit } = PASSWORD_KDF_LIMITS
    expect(() => checkPasswordKdf(opslimit.min, memlimit.min)).not.toThrow()
    expect(() => checkPasswordKdf(opslimit.max, memlimit.max)).not.toThrow()
  })

  it('is deterministic for a password, salt and settings', () => {
    const salt = new Uint8Array(16).fill(7)
    const a = derivePasswordKey(sodium, 'correct horse', salt, 2n, 32n * MiB)
    const b = derivePasswordKey(sodium, 'correct horse', salt, 2n, 32n * MiB)
    const c = derivePasswordKey(sodium, 'correct horsf', salt, 2n, 32n * MiB)
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
    expect(a.length).toBe(32)
  })
})

describe('subkeys', () => {
  it('uses distinct 8-byte ASCII contexts', () => {
    const contexts = Object.values(KDF_CONTEXTS)
    expect(new Set(contexts).size).toBe(contexts.length)
    for (const context of contexts) expect(context).toMatch(/^[\x20-\x7e]{8}$/)
  })

  it('gives each purpose its own key', () => {
    const key = new Uint8Array(32).fill(3)
    const keys = Object.keys(KDF_CONTEXTS).map((purpose) =>
      Buffer.from(
        deriveSubkey(sodium, key, purpose as keyof typeof KDF_CONTEXTS),
      ).toString('hex'),
    )
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('login secrets', () => {
  it('splits the password into two unrelated values, salted by the address', () => {
    const a = deriveLoginSecrets(
      sodium,
      'Owner@Example.invalid',
      'pass phrase 1',
    )
    expect(a.auth).not.toBe(a.unlock)
    expect(a.auth).not.toContain('pass')
    expect(a.auth).toMatch(/^[\w-]{43}$/)
    expect(a.unlock).toMatch(/^[\w-]{43}$/)
    // The address is normalised; a different address or password differs.
    expect(
      deriveLoginSecrets(sodium, ' owner@example.invalid ', 'pass phrase 1'),
    ).toEqual(a)
    const other = deriveLoginSecrets(
      sodium,
      'other@example.invalid',
      'pass phrase 1',
    )
    expect(other.auth).not.toBe(a.auth)
    expect(other.unlock).not.toBe(a.unlock)
    expect(
      deriveLoginSecrets(sodium, 'owner@example.invalid', 'pass phrase 2')
        .unlock,
    ).not.toBe(a.unlock)
  })
})

describe('fingerprints and safety numbers', () => {
  const key = new Uint8Array(32).fill(1)

  it('separates signing and receiving keys', () => {
    expect(fingerprint(sodium, KeyKind.signing, key)).not.toEqual(
      fingerprint(sodium, KeyKind.receiving, key),
    )
  })

  it('gives both people the same 60 digits', () => {
    const a = fingerprint(sodium, KeyKind.signing, key)
    const b = fingerprint(sodium, KeyKind.signing, new Uint8Array(32).fill(2))
    const number = safetyNumber(a, b)
    expect(number).toBe(safetyNumber(b, a))
    expect(number).toMatch(/^(\d{5} ){11}\d{5}$/)
  })

  it('computes each half from 5-byte chunks modulo 100000', () => {
    const low = new Uint8Array(32) // all zero → 00000 × 6
    const high = new Uint8Array(32).fill(0xff) // 2^40-1 mod 100000 = 27775
    expect(safetyNumber(high, low).replaceAll(' ', '')).toBe(
      '0'.repeat(30) + '27775'.repeat(6),
    )
  })
})

describe('recovery key', () => {
  it('round-trips through 52 Crockford characters in groups of 4', () => {
    const key = sodium.randombytes_buf(32)
    const text = formatRecoveryKey(key)
    expect(text).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/)
    expect(parseRecoveryKey(text)).toEqual(key)
  })

  it('accepts lower case, spaces and the look-alike letters', () => {
    const key = new Uint8Array(32).fill(0x11)
    const text = formatRecoveryKey(key)
    const typed = text
      .toLowerCase()
      .replaceAll('-', ' ')
      .replaceAll('1', 'l')
      .replaceAll('0', 'o')
    expect(parseRecoveryKey(typed)).toEqual(key)
  })

  it('rejects wrong lengths, characters and padding', () => {
    const text = formatRecoveryKey(new Uint8Array(32)).replaceAll('-', '')
    expect(() => parseRecoveryKey(text.slice(1))).toThrow(CryptoFormatError)
    expect(() => parseRecoveryKey(text.slice(1) + 'U')).toThrow(
      CryptoFormatError,
    )
    expect(() => parseRecoveryKey(text.slice(0, 51) + '1')).toThrow(/padding/)
  })

  it('has a short form of 26 characters for a 16-byte seed', () => {
    const seed = sodium.randombytes_buf(16)
    const text = formatShortRecoveryKey(seed)
    expect(text).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{2}$/)
    expect(parseRecoveryKey(text.toLowerCase())).toEqual(seed)
    const root = expandRecoverySeed(sodium, seed)
    expect(root).toHaveLength(32)
    expect(expandRecoverySeed(sodium, seed)).toEqual(root)
    expect(root).not.toEqual(
      expandRecoverySeed(sodium, sodium.randombytes_buf(16)),
    )
    const compact = text.replaceAll('-', '')
    expect(() => parseRecoveryKey(compact.slice(0, 25) + '1')).toThrow(
      /padding/,
    )
  })
})

describe('signatures', () => {
  const certificate = {
    userId: new Uint8Array(16).fill(1),
    keyVersion: 1n,
    signingPublicKey: new Uint8Array(32),
    receivingPublicKey: new Uint8Array(32).fill(2),
    createdAt: 1_700_000_000n,
  }

  it('verifies only the signed fields with the signer’s key', () => {
    const keys = sodium.crypto_sign_seed_keypair(new Uint8Array(32).fill(5))
    const record = { ...certificate, signingPublicKey: keys.publicKey }
    const signature = signCanonical(
      sodium,
      userKeySchema,
      record,
      keys.privateKey,
    )
    expect(
      verifyCanonical(sodium, userKeySchema, record, signature, keys.publicKey),
    ).toBe(true)
    expect(
      verifyCanonical(
        sodium,
        userKeySchema,
        { ...record, keyVersion: 2n },
        signature,
        keys.publicKey,
      ),
    ).toBe(false)
    const other = sodium.crypto_sign_seed_keypair(new Uint8Array(32).fill(6))
    expect(
      verifyCanonical(
        sodium,
        userKeySchema,
        record,
        signature,
        other.publicKey,
      ),
    ).toBe(false)
  })
})

describe('invite proof', () => {
  const fields = {
    inviteId: new Uint8Array(16).fill(1),
    inviterSigningPublicKey: new Uint8Array(32).fill(2),
    inviteeUserId: new Uint8Array(16).fill(3),
    inviteeKeyVersion: 1n,
    inviteeSigningPublicKey: new Uint8Array(32).fill(4),
    inviteeReceivingPublicKey: new Uint8Array(32).fill(5),
  }
  const secret = new Uint8Array(32).fill(9)

  it('fails when any key is swapped or the secret differs', () => {
    const proof = inviteProof(sodium, secret, fields)
    expect(verifyInviteProof(sodium, secret, fields, proof)).toBe(true)
    expect(
      verifyInviteProof(
        sodium,
        secret,
        { ...fields, inviteeReceivingPublicKey: new Uint8Array(32) },
        proof,
      ),
    ).toBe(false)
    expect(verifyInviteProof(sodium, new Uint8Array(32), fields, proof)).toBe(
      false,
    )
    expect(verifyInviteProof(sodium, secret, fields, proof.subarray(1))).toBe(
      false,
    )
  })
})
