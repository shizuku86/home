import { catalogSuggestion } from '../../../../shared/book-catalog'
import type { CatalogRecord } from '../../../../shared/book-catalog'
import { normalizeIsbn } from '../../../../shared/ean13'
import type { LibraryEntries } from './library-entries'
import { namesBy, seriesAuthors } from './library-queries'
import { answer, fail } from '../sealed-records/record-response'

/**
 * An ISBN's catalog record (`GET /books/lookup`), with the series and
 * authors already in the library suggested for it.
 */
export async function lookupBook(
  params: URLSearchParams,
  entries: LibraryEntries,
  catalog: (isbn13: string) => Promise<CatalogRecord | null>,
) {
  const isbn13 = normalizeIsbn(params.get('isbn'))
  if (!isbn13) return fail(400, 'Invalid ISBN-13')
  const [record] = await Promise.all([catalog(isbn13), entries.ensureLoaded()])
  if (!record) return fail(404, 'Book metadata not found')
  const live = entries.live()
  return answer(
    200,
    catalogSuggestion(record, {
      priceCode: params.get('priceCode'),
      existingSeries: namesBy(live, (book) => [book.seriesName]).slice(0, 200),
      seriesAuthors: (name) => seriesAuthors(live, name),
    }),
  )
}
