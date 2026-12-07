import { createContext, useContext } from 'react'
import type { BookSort } from '#/lib/book-list/options'
import type { TableColumn } from '#/lib/book-list/table-columns'

/**
 * Someone else's shelf (docs/e2ee-design.md 4.9): the same list to search,
 * filter and sort, but nothing to choose, edit or open, and none of the
 * owner-only parts (places, prices, copies). The books come from the
 * shelf, so they hold nothing private to begin with.
 */
export const SharedShelf = createContext(false)

export const useShared = () => useContext(SharedShelf)

/** Owner-only columns, sorts and filters, left out of a shared shelf. */
export const ownerColumns = new Set<TableColumn>([
  'location',
  'copies',
  'updated',
])

export const ownerSorts = new Set<BookSort>(['updated'])
