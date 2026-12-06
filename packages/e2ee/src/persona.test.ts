import { beforeAll, describe, expect, it } from 'vitest'

import { checkPublicKeys, accountId } from './account'
import {
  createPersonaKeys,
  mergePersonaVault,
  personaEntry,
  personaSecrets,
  personaVaultView,
} from './persona'
import { accountKeys } from './keys'
import { loadSodium } from './sodium'
import type { Sodium } from './sodium'

let sodium: Sodium
beforeAll(async () => {
  sodium = await loadSodium()
})

const id = '11111111-1111-4111-8111-111111111111'

describe('persona keys', () => {
  it('certifies new keys for the persona’s ID only', () => {
    const { entry, wire } = createPersonaKeys(sodium, id, new Date(1000_000))
    expect(() =>
      checkPublicKeys(sodium, accountId(sodium, id), wire),
    ).not.toThrow()
    expect(() =>
      checkPublicKeys(sodium, accountId(sodium, 'owner'), wire),
    ).toThrow()
    const secrets = personaSecrets(sodium, entry)
    const keys = accountKeys(
      sodium,
      secrets.signingSeed,
      secrets.receivingSecretKey,
    )
    expect(sodium.to_base64(keys.receivingPublicKey, 7)).toBe(
      wire.receivingPublicKey,
    )
    // Each persona gets keys of its own.
    expect(
      createPersonaKeys(sodium, id, new Date()).wire.signingPublicKey,
    ).not.toBe(wire.signingPublicKey)
  })
})

describe('the vault as a persona sees it', () => {
  const entry = {
    signingSeed: 's',
    receivingSecretKey: 'r',
    signingPublicKey: 'p',
    followersAudience: 'its-followers',
  }
  const vault = {
    schema: 1,
    followersAudience: 'user-followers',
    privateAudience: 'user-private',
    audiences: { 'user-followers': { keys: { '1': 'k' } } },
    contacts: { friend: { name: 'friend' } },
    personas: { [id]: entry },
  }

  it('shows the persona’s own audiences and the shared contacts', () => {
    expect(personaVaultView(vault, id)).toEqual({
      schema: 1,
      followersAudience: 'its-followers',
      contacts: { friend: { name: 'friend' } },
    })
    expect(() => personaVaultView(vault, 'nobody')).toThrow()
  })

  it('puts changes back where they belong, leaving the user’s own', () => {
    const view = personaVaultView(vault, id)
    const merged = mergePersonaVault(vault, id, {
      ...view,
      audiences: { 'its-followers': { keys: { '1': 'x' } } },
      contacts: { friend: { name: 'friend' }, other: { name: 'other' } },
    })
    expect(merged.followersAudience).toBe('user-followers')
    expect(merged.privateAudience).toBe('user-private')
    expect(merged.audiences).toEqual(vault.audiences)
    expect(merged.contacts).toEqual({
      friend: { name: 'friend' },
      other: { name: 'other' },
    })
    expect(personaEntry(merged, id)).toEqual({
      ...entry,
      audiences: { 'its-followers': { keys: { '1': 'x' } } },
    })
    // Its secrets stay.
    expect(personaEntry(merged, id)?.signingSeed).toBe('s')
  })
})
