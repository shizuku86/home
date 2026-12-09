import { coverUrl, isText, optional, texts } from './field-values'
import { magazineOf } from './magazine-of'
import type { PublicBook } from '../../../shared/public-account'

/**
 * The book as it is kept: only the known fields, each checked, so nothing
 * else the browser sent is stored or served. Undefined if anything is off.
 */
export function bookOf(value: unknown): PublicBook | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const b = value as Record<string, unknown>
  const book = {
    title: isText(b.title, 500) && b.title ? b.title : undefined,
    subtitle: optional(b.subtitle, 500),
    authors: texts(b.authors, 50, 200),
    seriesName: optional(b.seriesName, 500),
    volumeNumber: optional(b.volumeNumber, 50),
    publisher: optional(b.publisher, 200),
    coverImageUrl: coverUrl(b.coverImageUrl),
    tags: texts(b.tags, 50, 100),
    readingStatus: isText(b.readingStatus, 40) ? b.readingStatus : undefined,
    rating:
      b.rating === null || b.rating === undefined
        ? null
        : typeof b.rating === 'number' &&
            Number.isFinite(b.rating) &&
            b.rating >= 0 &&
            b.rating <= 10
          ? b.rating
          : undefined,
    isbn13: optional(b.isbn13, 20),
    label: optional(b.label, 200),
    labelNumber: optional(b.labelNumber, 50),
    genres: texts(b.genres, 20, 60),
    language: optional(b.language, 20),
    publishedDate: optional(b.publishedDate, 20),
    addedOn:
      b.addedOn === undefined || b.addedOn === null
        ? null
        : typeof b.addedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.addedOn)
          ? b.addedOn
          : undefined,
    magazine: magazineOf(b.magazine),
  }
  return Object.values(book).includes(undefined)
    ? undefined
    : (book as PublicBook)
}
