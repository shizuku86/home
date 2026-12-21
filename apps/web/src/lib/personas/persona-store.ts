import type { Store } from '@shizuku86/e2ee'

import { loadCrypto } from '../crypto'
import { storeCheckpoints } from '../keys/checkpoints'
import type { VaultContents } from '../keys/keyring-types'
import { storeTransport } from '../keys/store-transport'
import { PersonaError } from './persona-error'

import { textOf } from '../text/text'
import personasText from '../../text/personas.gen'

const say = textOf(personasText)
// An added persona's keys are kept in the user's vault, and it acts
// through a store of its own that names it in `X-Persona`. The first
// persona is the user: the keyring's own store.

/** What the keyring lends: the unlocked vault and the way to change it. */
export interface PersonaKeyring {
  authUserId: string
  /** The newest vault contents, read at each call (`useKeyring().readVault`). */
  readVault: () => VaultContents | undefined
  updateVault: (
    change: (vault: VaultContents) => VaultContents | undefined,
  ) => Promise<VaultContents>
  /** The keys' current unlock (`useKeyring().currentUnlock`). */
  currentUnlock: () => object | undefined
}

/** The store that acts as the persona `personaId` (not the first). */
export async function personaStore(
  keyring: PersonaKeyring,
  personaId: string,
): Promise<Store> {
  const { e2ee, sodium } = await loadCrypto()
  // Like the user's own store, it works only while the keys stay open as
  // they were when it was made: locked once, it is done for good.
  const unlock = keyring.currentUnlock()
  const locked = () => new PersonaError(say('persona-store.persona-error'))
  // Read afresh each time: the user's store or another persona's may have
  // pinned someone meanwhile (the people pinned are shared).
  const current = () => {
    const vault = keyring.readVault()
    if (!vault) throw locked()
    return vault
  }
  if (!unlock) throw locked()
  const entry = e2ee.personaEntry(current(), personaId)
  if (!entry) throw new PersonaError(say('persona-store.persona-error-2'))
  return e2ee.createStore({
    sodium,
    authUserId: personaId,
    secrets: e2ee.personaSecrets(sodium, entry),
    signingPublicKey: entry.signingPublicKey,
    readVault: () => e2ee.personaVaultView(current(), personaId),
    updateVault: async (change) => {
      const next = await keyring.updateVault((vault) => {
        const view = change(e2ee.personaVaultView(vault, personaId))
        return view ? e2ee.mergePersonaVault(vault, personaId, view) : undefined
      })
      return e2ee.personaVaultView(next, personaId)
    },
    checkpoints: storeCheckpoints,
    transport: storeTransport(
      keyring.authUserId,
      () => keyring.currentUnlock() === unlock,
      personaId,
    ),
  })
}
