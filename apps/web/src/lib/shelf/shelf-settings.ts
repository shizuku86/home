import { shelfViewOf } from '../../../../shared/list-view'
import type { ShelfView } from '../../../../shared/list-view'

// How an account shows its shelf to others (its followers, and anyone on
// its public page), chosen for each account and kept in the vault.

export interface ShelfSettings {
  /** Only the books the owner rated are shown. */
  ratedOnly: boolean
  view: ShelfView
}

export const defaultShelfSettings: ShelfSettings = {
  ratedOnly: false,
  view: {},
}

/** An account's settings as kept in the vault; the defaults when unset. */
export function shelfSettingsOf(value: unknown): ShelfSettings {
  if (typeof value !== 'object' || value === null)
    return { ...defaultShelfSettings, view: {} }
  const { ratedOnly, view } = value as Record<string, unknown>
  return { ratedOnly: ratedOnly === true, view: shelfViewOf(view) }
}
