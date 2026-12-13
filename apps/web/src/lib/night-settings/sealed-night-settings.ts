import { createSealedSingleItem } from '../sealed-records/sealed-single-item'
import type { SealedStore } from '../sealed-records/sealed-store'
import { nightSettingsOf } from './night-settings'
import type { NightSettings } from './night-settings'

// The night settings in encrypted storage (docs/e2ee-design.md 5.1.8): one
// item, of kind `nightSettings`, in the sleep records' audience, shared by
// every device; none until the user saves them.

export const NIGHT_SETTINGS_KIND = 10

export interface SealedNightSettingsDeps {
  store: SealedStore<typeof NIGHT_SETTINGS_KIND>
  audienceId: string
  now?: () => number
  newId?: () => string
}

export function createSealedNightSettings(deps: SealedNightSettingsDeps) {
  const item = createSealedSingleItem({
    ...deps,
    kind: NIGHT_SETTINGS_KIND,
    valueOf: nightSettingsOf,
    name: 'night settings',
  })

  /** Saves settings that can be used; refuses others. */
  async function put(settings: NightSettings) {
    const value = nightSettingsOf(settings)
    if (!value) throw new Error('the night settings cannot be used')
    await item.put(value)
  }

  return { get: item.get, put }
}

export type SealedNightSettings = ReturnType<typeof createSealedNightSettings>
