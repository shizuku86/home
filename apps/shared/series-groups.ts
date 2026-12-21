import { bySeries, volumeOf } from './book-order'
import { sharedLanguage } from './shared-language'
import { textIn } from './text-of'
import booksText from './text/books.gen'
import type { OrderedBook } from './book-order'
import { summarizeRatings } from './ratings'
import type { RatingSummary } from './ratings'

const say = textIn(booksText, sharedLanguage)

/** A series shown as one entry: its lowest volume stands for all of them. */
export interface SeriesGroup<T extends OrderedBook> {
  seriesName: string
  /** In series and volume order; the first is the representative. */
  books: T[]
  rating: RatingSummary | null
}

export type ListEntry<T extends OrderedBook> =
  { kind: 'book'; book: T } | ({ kind: 'series' } & SeriesGroup<T>)

/** The volume range, such as `1〜72巻`, or null without numeric volumes. */
export function volumeRange(books: readonly OrderedBook[]) {
  const volumes = books.map(volumeOf).filter((value) => !Number.isNaN(value))
  if (volumes.length === 0) return null
  const [low, high] = [Math.min(...volumes), Math.max(...volumes)]
  return low === high
    ? say('volume.one', { low })
    : say('volume.range', { low, high })
}

/**
 * Collapses each series with two or more of the given books into one entry,
 * placed where its first book appears in the given order. Series listed in
 * `expanded` (chosen in the series filter) keep every volume.
 */
export function groupBySeries<T extends OrderedBook>(
  books: readonly T[],
  expanded: readonly string[] = [],
): ListEntry<T>[] {
  const members = new Map<string, T[]>()
  for (const book of books) {
    if (!book.seriesName || expanded.includes(book.seriesName)) continue
    const list = members.get(book.seriesName) ?? []
    list.push(book)
    members.set(book.seriesName, list)
  }
  const entries: ListEntry<T>[] = []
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
