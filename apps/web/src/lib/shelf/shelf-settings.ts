import { listDefaultsOf } from '../book-list/list-defaults'
import type { ListDefaults, ListKind } from '../book-list/list-defaults'
import { ownerSorts } from '../book-list/options'

// How an account shows its shelf to others (its followers, and anyone on
// its public page), chosen for each account and kept in the vault.

/**
 * How the shelf opens for those who see it, for books and for magazines;
 * a kind left out opens as each viewer's own defaults.
 */
export type ShelfView = Partial<Record<ListKind, ListDefaults>>

export interface ShelfSettings {
  /** Only the books the owner rated are shown. */
  ratedOnly: boolean
  view: ShelfView
}

export const defaultShelfSettings: ShelfSettings = {
  ratedOnly: false,
  view: {},
}

const kinds: readonly ListKind[] = ['books', 'magazines']

/**
 * A shelf's view, checked: a kind that is not valid, or sorts by what
 * only the owner has, is left out.
 */
export function shelfViewOf(value: unknown): ShelfView {
  if (typeof value !== 'object' || value === null) return {}
  const view: ShelfView = {}
  for (const kind of kinds) {
    const defaults = listDefaultsOf((value as Record<string, unknown>)[kind])
    if (defaults && !ownerSorts.has(defaults.sort)) view[kind] = defaults
  }
  return view
}

/** An account's settings as kept in the vault; the defaults when unset. */
export function shelfSettingsOf(value: unknown): ShelfSettings {
  if (typeof value !== 'object' || value === null)
    return { ...defaultShelfSettings, view: {} }
  const { ratedOnly, view } = value as Record<string, unknown>
  return { ratedOnly: ratedOnly === true, view: shelfViewOf(view) }
}
