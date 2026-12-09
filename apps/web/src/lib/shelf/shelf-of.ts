import type { BookView } from '../books/book-view'
import { shelfMagazineOf } from './shelf-book'
import type { Shelf } from './shelf-book'
import { defaultShelfSettings } from './shelf-settings'
import { shelfViewOf } from '../../../../shared/list-view'
import type { ShelfSettings } from './shelf-settings'

/**
 * Which books a shelf shows: the main account's, those made public (4.9;
 * a book without the field is private); an added account's, those shown
 * to it (docs/accounts-design.md A2).
 */
export function shownOn(persona?: string) {
  return (book: BookView) =>
    persona ? book.shownTo.includes(persona) : book.visibility === 'public'
}

/**
 * The shelf others are given, as text: the books shown on it (only the
 * rated ones, if so chosen), each as `ShelfBook`, and how it opens.
 */
export function shelfOf(
  books: BookView[],
  persona?: string,
  settings: ShelfSettings = defaultShelfSettings,
): string {
  const view = shelfViewOf(settings.view)
  const shelf: Shelf = {
    shelf: 1,
    books: books
      .filter(shownOn(persona))
      .filter((book) => !settings.ratedOnly || book.rating !== null)
      .map((book) => ({
        title: book.title,
        subtitle: book.subtitle,
        authors: book.authors.map((a) => a.name),
        seriesName: book.seriesName,
        volumeNumber: book.volumeNumber,
        publisher: book.publisher,
        coverImageUrl: book.coverImageUrl,
        tags: book.tags,
        readingStatus: book.readingStatus,
        rating: book.rating,
        isbn13: book.isbn13,
        label: book.label,
        labelNumber: book.labelNumber,
        genres: book.genres,
        language: book.language,
        publishedDate: book.publishedDate,
        addedOn: book.createdAt.slice(0, 10),
        ...(book.magazine ? { magazine: shelfMagazineOf(book.magazine) } : {}),
      }))
      .sort(
        (a, b) =>
          (a.seriesName ?? a.title).localeCompare(b.seriesName ?? b.title) ||
          (a.volumeNumber ?? '').localeCompare(b.volumeNumber ?? '', 'ja', {
            numeric: true,
          }) ||
          a.title.localeCompare(b.title),
      ),
    ...(Object.keys(view).length ? { view } : {}),
  }
  return JSON.stringify(shelf)
}
