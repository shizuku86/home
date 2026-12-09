import { bookSorts, defaultSort, ownerSorts } from './book-order'
import type { BookSort } from './book-order'

// How a list of books is shown: its sort, grouping and layout. Each user
// keeps their own defaults (encrypted in their vault), for books and for
// magazines; an account can choose how its shelf opens for others, which
// its public page (portfolio.shizuku86.com) follows too. Until a user
// chooses, the books are shown one by one, as covers.

/** Cards, a text table, or a wall of large covers (書影). */
export type BookLayout = 'card' | 'table' | 'cover'
export const bookLayouts: readonly BookLayout[] = ['card', 'table', 'cover']

/** Each series once, or every book on its own. */
export type BookGrouping = 'series' | 'book'
export const bookGroupings: readonly BookGrouping[] = ['series', 'book']

/** Which list the defaults are for. */
export type ListKind = 'books' | 'magazines'

export interface ListDefaults {
  sort: BookSort
  group: BookGrouping
  layout: BookLayout
}

/** The defaults until the user sets their own. */
export const fallbackListDefaults: ListDefaults = {
  sort: defaultSort,
  group: 'book',
  layout: 'cover',
}

/** Defaults as kept in the vault; undefined when they are not valid. */
export function listDefaultsOf(value: unknown): ListDefaults | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { sort, group, layout } = value as Record<string, unknown>
  if (
    typeof sort !== 'string' ||
    !Object.hasOwn(bookSorts, sort) ||
    !bookGroupings.includes(group as BookGrouping) ||
    !bookLayouts.includes(layout as BookLayout)
  )
    return undefined
  return {
    sort: sort as BookSort,
    group: group as BookGrouping,
    layout: layout as BookLayout,
  }
}

export function sameListDefaults(a: ListDefaults, b: ListDefaults) {
  return a.sort === b.sort && a.group === b.group && a.layout === b.layout
}

/**
 * How a shelf opens for those who see it, for books and for magazines; a
 * kind left out opens as each viewer's own defaults.
 */
export type ShelfView = Partial<Record<ListKind, ListDefaults>>

const listKinds: readonly ListKind[] = ['books', 'magazines']

/**
 * A shelf's view, checked: a kind that is not valid, or sorts by what
 * only the owner has, is left out.
 */
export function shelfViewOf(value: unknown): ShelfView {
  if (typeof value !== 'object' || value === null) return {}
  const view: ShelfView = {}
  for (const kind of listKinds) {
    const defaults = listDefaultsOf((value as Record<string, unknown>)[kind])
    if (defaults && !ownerSorts.has(defaults.sort)) view[kind] = defaults
  }
  return view
}
