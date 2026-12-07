import { createContext, useContext } from 'react'
import type { Keyring } from './keyring-types'

/** The account keys in this tab, given by `KeyringProvider`. */
export const KeyringContext = createContext<Keyring | null>(null)

export function useKeyring() {
  const keyring = useContext(KeyringContext)
  if (!keyring) throw new Error('KeyringProvider is required')
  return keyring
}
