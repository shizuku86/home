import { describe, expect, it, vi } from 'vitest'

import { loadCrypto } from '../crypto'
import type { VaultContents } from '../keys/keyring-types'
import { personaStore } from './persona-store'
import type { PersonaKeyring } from './persona-store'

const opens: (() => boolean)[] = []
vi.mock('../keys/store-transport', () => ({
  storeTransport: (_user: string, open: () => boolean) => {
    opens.push(open)
    return { request: vi.fn() }
  },
}))

const personaId = '11111111-1111-4111-8111-111111111111'

async function keyringWithPersona() {
  const { e2ee, sodium } = await loadCrypto()
  const { entry } = e2ee.createPersonaKeys(sodium, personaId, new Date())
  const vault = {
    ...e2ee.EMPTY_VAULT,
    personas: { [personaId]: entry },
  } as VaultContents
  let unlock: object | undefined = {}
  const keyring: PersonaKeyring = {
    authUserId: 'owner',
    readVault: () => (unlock ? vault : undefined),
    updateVault: async () => vault,
    currentUnlock: () => unlock,
  }
  return {
    keyring,
    lock: () => (unlock = undefined),
    unlockAgain: () => (unlock = {}),
  }
}

describe('personaStore', () => {
  it('reaches the API only while the keys stay open as when it was made', async () => {
    const { keyring, lock, unlockAgain } = await keyringWithPersona()
    await personaStore(keyring, personaId)
    const open = opens.at(-1)!
    expect(open()).toBe(true)
    lock()
    expect(open()).toBe(false)
    unlockAgain()
    expect(open()).toBe(false)

    await personaStore(keyring, personaId)
    expect(opens.at(-1)!()).toBe(true)
  })

  it('is not made while the keys are locked', async () => {
    const { keyring, lock } = await keyringWithPersona()
    lock()
    await expect(personaStore(keyring, personaId)).rejects.toThrow(
      '先にパスワードを入力してください。',
    )
  })
})
