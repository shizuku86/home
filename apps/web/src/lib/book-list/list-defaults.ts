import { bookLayouts, bookSorts, defaultSort } from './options'
import type { BookLayout, BookSort } from './options'

// How a list of books is shown when its address does not say: each user's
// own choice, kept encrypted in their vault, for books and for magazines
// (someone's shelf follows the books'). Until a user chooses, the books
// are shown one by one, as covers.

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
