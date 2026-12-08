import {
  amazonProductUrlFromIsbn,
  amazonSearchUrl,
} from '../../../shared/amazon-url'
import { normalizePublisher } from '../../../shared/book-text'
import type {
  MetadataProvider,
  ProviderRecord,
  BookLookupResult,
} from './lookup-types'
import { japaneseFirstDescription } from './japanese-description'

const priority: MetadataProvider[] = ['openbd', 'ndl', 'google_books']

type OptionalField =
  'publisher' | 'publishedDate' | 'description' | 'coverImageUrl'

/**
 * Fill each field from the highest-priority provider that has it.
 * The title and its subtitle come from the same provider.
 */
export function mergeProviderRecords(
  isbn13: string,
  records: (ProviderRecord | null)[],
): BookLookupResult | null {
  const found = records
    .filter((value): value is ProviderRecord => !!value)
    .sort((a, b) => priority.indexOf(a.source) - priority.indexOf(b.source))
  const primary = found.find((value) => value.title)
  if (!primary?.title) return null
  const first = (key: OptionalField) =>
    found.map((value) => value[key]).find(Boolean) ?? null

  return {
    isbn13,
    title: primary.title,
    subtitle: primary.subtitle,
    publisher: normalizePublisher(first('publisher')),
    publishedDate: first('publishedDate'),
    description: japaneseFirstDescription(isbn13, primary.title, found),
    coverImageUrl: first('coverImageUrl'),
    metadataSource: primary.source,
    metadataSourceId: primary.sourceId,
    amazonUrl: amazonSearchUrl(isbn13),
    amazonProductUrl: amazonProductUrlFromIsbn(isbn13),
    authors: found.find((value) => value.authors.length > 0)?.authors ?? [],
    seriesHints: found.flatMap((value) => value.seriesHints),
  }
}
