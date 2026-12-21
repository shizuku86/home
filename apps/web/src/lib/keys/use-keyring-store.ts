import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { BundleSecrets, Store, WireAccount } from '@shizuku86/e2ee'

import { loadCrypto } from '../crypto'
import { storeCheckpoints } from './checkpoints'
import { KeyringError } from './keyring-error'
import type { Keyring, VaultContents } from './keyring-types'
import { storeTransport } from './store-transport'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
/** One store per unlock; dropped with the keys. */
export function useKeyringStore({
  unlocked,
  authUserId,
  account,
  secrets,
  latestVault,
  updateVault,
}: {
  unlocked: boolean
  authUserId: string | undefined
  account: WireAccount | undefined
  secrets: RefObject<BundleSecrets | undefined>
  /** The newest vault, which the store reads right after a change. */
  latestVault: RefObject<VaultContents | undefined>
  updateVault: Keyring['updateVault']
}): Store | undefined {
  const [store, setStore] = useState<Store>()
  useEffect(() => {
    const held = secrets.current
    if (!unlocked || !held || !authUserId || !account) {
      setStore(undefined)
      return
    }
    let current = true
    const user = authUserId
    void loadCrypto().then(({ e2ee, sodium }) => {
      if (!current || secrets.current !== held) return
      setStore(
        e2ee.createStore({
          sodium,
          authUserId: user,
          secrets: held,
          signingPublicKey: account.signingPublicKey,
          readVault: () => {
            if (secrets.current !== held || !latestVault.current)
              throw new KeyringError(say('keyring-guards.keyring-error'))
            return latestVault.current
          },
          updateVault,
          checkpoints: storeCheckpoints,
          transport: storeTransport(user, () => secrets.current === held),
        }),
      )
    })
    return () => {
      current = false
    }
  }, [unlocked, authUserId, account, secrets, latestVault, updateVault])
  return store
}
