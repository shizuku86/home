import type { VaultContents } from '../keys/keyring-types'
import type { ListDefaults, ListKind } from '../../../../shared/list-view'
import { listDefaultsOf, sameListDefaults } from '../../../../shared/list-view'
import type { LibraryVault } from './library-vault'

/**
 * The vault change that keeps `defaults` for the `kind` list; nothing to
 * write when they are already kept.
 */
export function listDefaultsChange(kind: ListKind, defaults: ListDefaults) {
  return (current: VaultContents) => {
    const v = current as typeof current & LibraryVault
    const kept = listDefaultsOf(v.listDefaults?.[kind])
    if (kept && sameListDefaults(kept, defaults)) return undefined
    v.listDefaults = { ...v.listDefaults, [kind]: { ...defaults } }
    return v
  }
}
