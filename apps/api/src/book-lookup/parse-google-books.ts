import { largerGoogleCover } from '../../../shared/google-cover'
import {
  normalizeBookText,
  normalizePublishedDate,
} from '../../../shared/book-text'
import { splitCatalogTitle } from '../../../shared/book-title'
import type { ProviderRecord } from './lookup-types'
import {
  record,
  text,
  array,
  httpsUrl,
  catalogContributors,
} from './catalog-values'

export function parseGoogleBooks(
  payload: unknown,
  isbn13: string,
): ProviderRecord | null {
  // `q=isbn:` can return near matches; only accept the exact ISBN-13.
  const item = array(record(payload).items)
    .map(record)
    .find((candidate) =>
      array(record(candidate.volumeInfo).industryIdentifiers).some(
        (identifier) =>
          text(record(identifier).type) === 'ISBN_13' &&
          text(record(identifier).identifier) === isbn13,
      ),
    )
  if (!item) return null
  const volume = record(item.volumeInfo)
  const rawTitle = text(volume.title)
  if (!rawTitle) return null
  const { title, subtitle } = splitCatalogTitle(rawTitle, text(volume.subtitle))

  return {
    source: 'google_books',
    sourceId: text(item.id) ?? isbn13,
    title,
    subtitle,
    publisher: normalizeBookText(text(volume.publisher)),
    publishedDate: normalizePublishedDate(text(volume.publishedDate)),
    description: text(volume.description),
    coverImageUrl: googleCover(volume),
    authors: catalogContributors(
      array(volume.authors)
        .map(text)
        .filter((name): name is string => !!name)
        .map((name) => ({ name, roleCode: null })),
    ),
    seriesHints: [],
  }
}

/**
 * Search results usually only carry a ~128px `thumbnail`; the volume detail
 * endpoint adds `small`/`medium`/`large` when Google has them. The `edge=curl`
 * parameter draws a page-curl effect onto the image, so it is removed.
 */
export function googleCover(volumeInfo: unknown) {
  const links = record(record(volumeInfo).imageLinks)
  const url = [
    'extraLarge',
    'large',
    'medium',
    'small',
    'thumbnail',
    'smallThumbnail',
  ]
    .map((size) => text(links[size]))
    .find(Boolean)
  const cover = httpsUrl(url?.replace(/&edge=curl/g, '') ?? null)
  return cover && largerGoogleCover(cover)
}
