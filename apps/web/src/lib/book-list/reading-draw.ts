import type { ListedBook } from '../library-cache'
import {
  bySeries,
  readingStatusOf,
  volumeOf,
} from '../../../../shared/book-order'

/**
 * Books to choose from when deciding what to read next: 積読 and 読書中 only.
 * A run of consecutive volumes in a series counts once, represented by its
 * lowest volume, so a series with volumes 3–5 unread offers only volume 3.
 */
export function readingCandidates(books: ListedBook[]) {
  const pending = books.filter(
    (book) =>
      readingStatusOf(book) === 'unread' || readingStatusOf(book) === 'reading',
  )
  const loose: ListedBook[] = []
  const bySeriesName = new Map<string, ListedBook[]>()
  for (const book of pending) {
    if (!book.seriesName || Number.isNaN(volumeOf(book))) {
      loose.push(book)
      continue
    }
    const list = bySeriesName.get(book.seriesName) ?? []
    list.push(book)
    bySeriesName.set(book.seriesName, list)
  }
  const representatives: ListedBook[] = []
  for (const list of bySeriesName.values()) {
    list.sort((a, b) => volumeOf(a) - volumeOf(b))
    let previous = Number.NaN
    for (const book of list) {
      const volume = volumeOf(book)
      // A new run starts unless this volume follows (or repeats) the last.
      if (!(volume === previous || volume === previous + 1))
        representatives.push(book)
      previous = volume
    }
  }
  return [...representatives, ...loose].sort(bySeries)
}

export function pickRandom<T>(items: T[], random: () => number = Math.random) {
  if (items.length === 0) return null
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))]
}

/** Up to `count` different items, in random order. */
export function pickSeveral<T>(
  items: T[],
  count: number,
  random: () => number = Math.random,
) {
  const pool = [...items]
  const picked: T[] = []
  while (picked.length < count && pool.length > 0) {
    const index = Math.min(pool.length - 1, Math.floor(random() * pool.length))
    picked.push(...pool.splice(index, 1))
  }
  return picked
}
