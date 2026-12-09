import type { VaultContents } from '../keys/keyring-types'
import { shelfSettingsOf } from '../shelf/shelf-settings'
import type { ShelfSettings } from '../shelf/shelf-settings'
import type { LibraryVault } from './library-vault'

/**
 * The vault change that keeps `settings` for the shelf of `persona` (the
 * user's ID for the main account); nothing to write when already kept.
 */
export function shelfSettingsChange(persona: string, settings: ShelfSettings) {
  return (current: VaultContents) => {
    const v = current as typeof current & LibraryVault
    const kept = shelfSettingsOf(v.shelfSettings?.[persona])
    if (JSON.stringify(kept) === JSON.stringify(shelfSettingsOf(settings)))
      return undefined
    v.shelfSettings = {
      ...v.shelfSettings,
      [persona]: shelfSettingsOf(settings),
    }
    return v
  }
}
