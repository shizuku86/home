import type { VaultContents } from '../keys/keyring-types'
import type { Visibility } from '../books/stored-book'
import type { LibraryVault } from './library-vault'

/**
 * The vault change that sets who sees `key` (new books, or the sleep
 * records); nothing to write when it already is so (private when unset).
 */
export function visibilityChange(
  key: 'libraryDefaults' | 'sleepSharing',
  visibility: Visibility,
) {
  return (current: VaultContents) => {
    const v = current as typeof current & LibraryVault
    if ((v[key]?.visibility ?? 'private') === visibility) return undefined
    v[key] = { visibility }
    return v
  }
}
