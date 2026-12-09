import { magazineOf } from '../books/magazine'
import type { StoredMagazine } from '../books/magazine'
import type { ShelfView } from '../../../../shared/list-view'

// The shelf (docs/e2ee-design.md 4.9): what accepted followers see of the
// books, kept as one encrypted item in the followers audience.

/**
 * One book as followers see it: the book's own details and the owner's
 * status and score, nothing else (no notes, prices, places or copies).
 * The fields after `rating` came later: older shelves lack them.
 */
export interface ShelfBook {
  title: string
  subtitle: string | null
  authors: string[]
  seriesName: string | null
  volumeNumber: string | null
  publisher: string | null
  coverImageUrl: string | null
  tags: string[]
  readingStatus: string
  rating: number | null
  isbn13?: string | null
  label?: string | null
  labelNumber?: string | null
  genres?: string[]
  language?: string
  publishedDate?: string | null
  /** The day it was added (`2026-12-03`), for 登録が新しい順. */
  addedOn?: string
  /** A magazine issue (雑誌): its 雑誌コード and 号, not its barcode. */
  magazine?: ShelfMagazine
}

export type ShelfMagazine = Omit<StoredMagazine, 'jan'>

/** A shelf's magazine issue, checked; undefined if it is not one. */
export function shelfMagazineOf(value: unknown): ShelfMagazine | undefined {
  const magazine = magazineOf(
    typeof value === 'object' && value !== null
      ? { ...value, jan: null }
      : value,
  )
  if (!magazine) return undefined
  const { jan: _jan, ...shared } = magazine
  return shared
}

export interface Shelf {
  shelf: 1
  books: ShelfBook[]
  /** How the owner has it open for others; older shelves lack it. */
  view?: ShelfView
}
