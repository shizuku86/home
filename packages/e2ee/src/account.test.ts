import { beforeAll, describe, expect, it } from 'vitest'
import {
  accountId,
  createAccount,
  unlockWithHeldSecrets,
  encodeSecrets,
  fromBase64,
  reissueRecoveryKey,
  rewrapWithPassword,
  sealForPasskey,
  sealNextVault,
  toBase64,
  unlockAccount,
  unlockWithPasskey,
} from './account'
import type { WireAccount } from './account'
import { BundleKind } from './schemas'
import { CryptoFormatError, loadSodium } from './sodium'
import type { Sodium } from './sodium'

let sodium: Sodium
let created: ReturnType<typeof createAccount>
const user = 'u1-better-auth-id'
const start = { keyVersion: 1n, vaultVersion: 1n }

beforeAll(async () => {
  sodium = await loadSodium()
  created = createAccount(sodium, user, 'master pass phrase', new Date(0))
})

describe('account creation and unlocking', () => {
  it('derives a stable 16-byte account ID from the auth user ID', () => {
    expect(accountId(sodium, user)).toEqual(accountId(sodium, user))
    expect(accountId(sodium, user).length).toBe(16)
    expect(accountId(sodium, user)).not.toEqual(accountId(sodium, 'u2'))
  })

  it('opens with the master password and with the recovery key', () => {
    const byPassword = unlockAccount(
      sodium,
      user,
      created.wire,
      { password: 'master pass phrase' },
      start,
    )
    expect(byPassword.secrets).toEqual(created.secrets)
    expect(byPassword.vault).toEqual({ schema: 1 })
    expect(byPassword.needsRewrap).toBe(false)
    const byRecovery = unlockAccount(
      sodium,
      user,
      created.wire,
      { recoveryKey: created.recoveryKey.toLowerCase() },
      start,
    )
    expect(byRecovery.secrets).toEqual(created.secrets)
  })

  it('refuses a wrong password, another user and a rolled-back state', () => {
    expect(() =>
      unlockAccount(sodium, user, created.wire, { password: 'wrong' }, start),
    ).toThrow(/decryption failed/)
    expect(() =>
      unlockAccount(
        sodium,
        'someone-else',
        created.wire,
        {
          password: 'master pass phrase',
        },
        start,
      ),
    ).toThrow(/certificate/)
    expect(() =>
      unlockAccount(
        sodium,
        user,
        created.wire,
        {
          password: 'master pass phrase',
        },
        { keyVersion: 1n, vaultVersion: 2n },
      ),
    ).toThrow(/rolled back/)
  })

  it('refuses public keys the certificate does not sign', () => {
    const swapped: WireAccount = {
      ...created.wire,
      receivingPublicKey: toBase64(sodium, new Uint8Array(32).fill(1)),
    }
    expect(() =>
      unlockAccount(
        sodium,
        user,
        swapped,
        { password: 'master pass phrase' },
        start,
      ),
    ).toThrow(/certificate/)
  })
})

describe('changing the password and the recovery key', () => {
  it('rewraps the same secrets under a new password', () => {
    const bundle = rewrapWithPassword(
      sodium,
      created.secrets,
      'new pass phrase',
    )
    const wire = {
      ...created.wire,
      bundles: [bundle, created.wire.bundles[1]!],
    }
    expect(
      unlockAccount(sodium, user, wire, { password: 'new pass phrase' }, start)
        .secrets,
    ).toEqual(created.secrets)
    expect(() =>
      unlockAccount(
        sodium,
        user,
        wire,
        { password: 'master pass phrase' },
        start,
      ),
    ).toThrow(CryptoFormatError)
  })

  it('reissues the recovery key', () => {
    const { recoveryKey, bundle } = reissueRecoveryKey(sodium, created.secrets)
    expect(bundle.kind).toBe(BundleKind.recovery)
    const wire = {
      ...created.wire,
      bundles: [created.wire.bundles[0]!, bundle],
    }
    expect(
      unlockAccount(sodium, user, wire, { recoveryKey }, start).secrets,
    ).toEqual(created.secrets)
    expect(() =>
      unlockAccount(
        sodium,
        user,
        wire,
        { recoveryKey: created.recoveryKey },
        start,
      ),
    ).toThrow(/decryption failed/)
  })
})

describe('vault updates', () => {
  it('seals the next version and opens it with the checkpoint', () => {
    const next = sealNextVault(sodium, created.secrets, 1n, {
      schema: 1,
      note: 'x',
    })
    expect(next.version).toBe('2')
    const opened = unlockAccount(
      sodium,
      user,
      { ...created.wire, vault: next },
      { password: 'master pass phrase' },
      { keyVersion: 1n, vaultVersion: 2n },
    )
    expect(opened.vault).toEqual({ schema: 1, note: 'x' })
    // Presenting the next ciphertext with the old version number fails.
    expect(() =>
      unlockAccount(
        sodium,
        user,
        { ...created.wire, vault: { ...next, version: '1' } },
        { password: 'master pass phrase' },
        start,
      ),
    ).toThrow(/decryption failed/)
  })
})

describe('keys kept on this device', () => {
  it('opens the account and its vault with the kept secrets', () => {
    const bytes = encodeSecrets(created.secrets)
    const opened = unlockWithHeldSecrets(
      sodium,
      user,
      created.wire,
      bytes,
      start,
    )
    expect(opened.secrets).toEqual(created.secrets)
    expect(opened.vault).toEqual({ schema: 1 })
    const other = createAccount(sodium, user, 'x'.repeat(12), new Date(0))
    expect(() =>
      unlockWithHeldSecrets(sodium, user, other.wire, bytes, start),
    ).toThrow(/no longer match/)
  })

  it('authenticates the vault and refuses rolled-back or invented versions', () => {
    const bytes = encodeSecrets(created.secrets)
    const next = sealNextVault(sodium, created.secrets, 1n, { schema: 1 })
    // An older vault than this device has seen.
    expect(() =>
      unlockWithHeldSecrets(sodium, user, created.wire, bytes, {
        keyVersion: 1n,
        vaultVersion: 2n,
      }),
    ).toThrow(/rolled back/)
    // A version number the vault was not sealed with.
    expect(() =>
      unlockWithHeldSecrets(
        sodium,
        user,
        { ...created.wire, vault: { ...next, version: '99' } },
        bytes,
        start,
      ),
    ).toThrow(/decryption failed/)
    // A changed ciphertext.
    const tampered = fromBase64(sodium, next.ciphertext)
    tampered[0] = (tampered[0] ?? 0) ^ 1
    expect(() =>
      unlockWithHeldSecrets(
        sodium,
        user,
        {
          ...created.wire,
          vault: { ...next, ciphertext: toBase64(sodium, tampered) },
        },
        bytes,
        start,
      ),
    ).toThrow(/decryption failed/)
  })
})

describe('base64url', () => {
  it('checks lengths and characters', () => {
    expect(toBase64(sodium, new Uint8Array([251, 255]))).toBe('-_8')
    expect(() => fromBase64(sodium, '-_8', 3)).toThrow(/expected 3 bytes/)
    expect(() => fromBase64(sodium, '+/8=')).toThrow(/base64url/)
  })
})

describe('keys wrapped by a passkey', () => {
  const credential = 'AbCdEfGhIjKlMnOpQrStUv'
  it('opens with the same passkey and PRF output only', () => {
    const prf = new Uint8Array(32).fill(7)
    const row = sealForPasskey(sodium, created.secrets, credential, prf)
    const opened = unlockWithPasskey(
      sodium,
      user,
      created.wire,
      row,
      credential,
      prf,
      start,
    )
    expect(opened.secrets).toEqual(created.secrets)
    expect(opened.vault).toEqual({ schema: 1 })
    // Another PRF output, another passkey's ID, another user: refused.
    expect(() =>
      unlockWithPasskey(
        sodium,
        user,
        created.wire,
        row,
        credential,
        new Uint8Array(32).fill(8),
        start,
      ),
    ).toThrow(/decryption failed/)
    expect(() =>
      unlockWithPasskey(
        sodium,
        user,
        created.wire,
        row,
        'AnotherCredentialId0',
        prf,
        start,
      ),
    ).toThrow(/decryption failed/)
    expect(() =>
      unlockWithPasskey(
        sodium,
        'someone-else',
        created.wire,
        row,
        credential,
        prf,
        start,
      ),
    ).toThrow(/decryption failed/)
    // A row for keys the account no longer has.
    const other = createAccount(sodium, user, 'x'.repeat(12), new Date(0))
    expect(() =>
      unlockWithPasskey(sodium, user, other.wire, row, credential, prf, start),
    ).toThrow(/no longer match/)
  })
})
