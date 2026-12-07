import type { ListedBook } from '../library-cache'
import { bySeries, volumeOf } from './book-order'
import { summarizeRatings } from './ratings'
import type { RatingSummary } from './ratings'

/** A series shown as one entry: its lowest volume stands for all of them. */
export interface SeriesGroup {
  seriesName: string
  /** In series and volume order; the first is the representative. */
  books: ListedBook[]
  rating: RatingSummary | null
}

export type ListEntry =
  { kind: 'book'; book: ListedBook } | ({ kind: 'series' } & SeriesGroup)

/** The volume range, such as `1〜72巻`, or null without numeric volumes. */
export function volumeRange(books: ListedBook[]) {
  const volumes = books.map(volumeOf).filter((value) => !Number.isNaN(value))
  if (volumes.length === 0) return null
  const [low, high] = [Math.min(...volumes), Math.max(...volumes)]
  return low === high ? `${low}巻` : `${low}〜${high}巻`
}

/**
 * Collapses each series with two or more of the given books into one entry,
 * placed where its first book appears in the given order. Series listed in
 * `expanded` (chosen in the series filter) keep every volume.
 */
export function groupBySeries(
  books: ListedBook[],
  expanded: readonly string[] = [],
): ListEntry[] {
  const members = new Map<string, ListedBook[]>()
  for (const book of books) {
    if (!book.seriesName || expanded.includes(book.seriesName)) continue
    const list = members.get(book.seriesName) ?? []
    list.push(book)
    members.set(book.seriesName, list)
  }
  const entries: ListEntry[] = []
  const placed = new Set<string>()
  for (const book of books) {
    const list = book.seriesName ? members.get(book.seriesName) : undefined
    // Labels such as 角川文庫 are kept apart from series, so every series
    // is one work, numbered (1巻) or not (上・下・昇龍篇).
    if (!list || list.length < 2) {
      entries.push({ kind: 'book', book })
      continue
    }
    if (placed.has(book.seriesName!)) continue
    placed.add(book.seriesName!)
    const ordered = [...list].sort(bySeries)
    entries.push({
      kind: 'series',
      seriesName: book.seriesName!,
      books: ordered,
      rating: summarizeRatings(ordered),
    })
  }
  return entries
}
