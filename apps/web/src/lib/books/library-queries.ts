import { normalizeBookText } from '../../../../shared/book-metadata'
import { viewOf } from './book-view'
import type { Entry } from './library-entries'
import { sameIssue } from './magazine'
import type { StoredMagazine } from './magazine'
import type { StoredBook } from './stored-book'

// What is read from the books as they are: the list, the names used in
// them, and what a new book would repeat.

const byUpdated = (a: [string, Entry], b: [string, Entry]) =>
  b[1].value.updatedAt - a[1].value.updatedAt || (a[0] < b[0] ? -1 : 1)

export function listBooks(live: [string, Entry][]) {
  return [...live].sort(byUpdated).map(([id, entry]) => viewOf(id, entry.value))
}

/** Names used in the books, most recently updated book first. */
export function namesBy(
  live: [string, Entry][],
  pick: (book: StoredBook) => (string | null)[],
) {
  const latest = new Map<string, number>()
  for (const [, { value: book }] of live)
    for (const name of pick(book))
      if (name && (latest.get(name) ?? -1) < book.updatedAt)
        latest.set(name, book.updatedAt)
  return [...latest.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([name]) => name)
}

/**
 * Contributors of the highest numbered volume of the series that has any,
 * so a new volume can reuse roles such as 原作 and 漫画.
 */
export function seriesAuthors(
  live: [string, Entry][],
  seriesName?: string | null,
) {
  const name = normalizeBookText(seriesName)
  if (!name) return []
  const volume = (book: StoredBook) =>
    /^[0-9]/.test(book.volumeNumber ?? '')
      ? parseInt(book.volumeNumber as string, 10)
      : null
  const latest = live
    .map(([, e]) => e.value)
    .filter((b) => b.seriesName === name && b.authors.length > 0)
    .sort(
      (a, b) =>
        (volume(b) ?? -Infinity) - (volume(a) ?? -Infinity) ||
        (b.publishedDate ?? '').localeCompare(a.publishedDate ?? '') ||
        b.createdAt - a.createdAt,
    )
    .at(0)
  return latest?.authors.map((a) => ({ name: a.name, role: a.role })) ?? []
}

/** The score most read volumes of the series share (in tenths). */
export function seriesRatingTenths(
  live: [string, Entry][],
  seriesName: string,
  exclude = '',
) {
  const counts = new Map<number, { count: number; latest: number }>()
  for (const [id, { value: book }] of live) {
    if (
      id === exclude ||
      book.seriesName !== seriesName ||
      book.ratingTenths === null ||
      book.readingStatus === 'unread'
    )
      continue
    const seen = counts.get(book.ratingTenths) ?? { count: 0, latest: 0 }
    counts.set(book.ratingTenths, {
      count: seen.count + 1,
      latest: Math.max(seen.latest, book.updatedAt),
    })
  }
  return (
    [...counts.entries()].sort(
      (a, b) => b[1].count - a[1].count || b[1].latest - a[1].latest,
    )[0]?.[0] ?? null
  )
}

export function duplicateIsbn(
  live: [string, Entry][],
  isbn13: string,
  except?: string,
) {
  return live.some(([id, e]) => id !== except && e.value.isbn13 === isbn13)
}

// One record per issue, read from a barcode or typed in.
export function duplicateIssue(
  live: [string, Entry][],
  magazine: StoredMagazine,
  except?: string,
) {
  return live.some(
    ([id, e]) =>
      id !== except &&
      !!e.value.magazine &&
      sameIssue(e.value.magazine, magazine),
  )
}
