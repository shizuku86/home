import { useCallback, useMemo } from 'react'

import { useKeyring } from '../keys/keyring-context'
import type { LibraryVault } from '../sealed-library/library-vault'
import { listDefaultsChange } from '../sealed-library/list-defaults-change'
import {
  fallbackListDefaults,
  listDefaultsOf,
} from '../../../../shared/list-view'
import type { ListDefaults, ListKind } from '../../../../shared/list-view'

/**
 * The user's defaults for the `kind` list, and the way to change them;
 * `fallback` where the user has kept none.
 */
export function useListDefaults(
  kind: ListKind,
  fallback: ListDefaults = fallbackListDefaults,
) {
  const keyring = useKeyring()
  const vault = keyring.vault as LibraryVault | undefined
  const kept = vault?.listDefaults?.[kind]
  const defaults = useMemo(
    () => listDefaultsOf(kept) ?? fallback,
    [kept, fallback],
  )
  const { updateVault } = keyring
  const save = useCallback(
    async (next: ListDefaults) => {
      await updateVault(listDefaultsChange(kind, next))
    },
    [kind, updateVault],
  )
  return { defaults, save }
}
