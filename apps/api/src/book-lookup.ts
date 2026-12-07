import type { AuthBindings } from './auth'
import type {
  ProviderRecord,
  BookLookupResult,
} from './book-lookup/lookup-types'
import { record } from './book-lookup/catalog-values'
import { parseOpenBd } from './book-lookup/parse-openbd'
import { parseNdlOpenSearch } from './book-lookup/parse-ndl'
import { parseGoogleBooks, googleCover } from './book-lookup/parse-google-books'
import { amazonCover } from './book-lookup/amazon-cover'
import { mergeProviderRecords } from './book-lookup/merge-records'
import { fetchCatalog } from './book-lookup/fetch-catalog'

export async function lookupBook(
  isbn13: string,
  env: AuthBindings,
): Promise<BookLookupResult | null> {
  const isbn = encodeURIComponent(isbn13)
  const providers: Promise<ProviderRecord | null>[] = [
    fetchCatalog(`https://api.openbd.jp/v1/get?isbn=${isbn}`)
      .then((response) => response.json())
      .then((payload) => parseOpenBd(payload, isbn13)),
    fetchCatalog(
      `https://ndlsearch.ndl.go.jp/api/opensearch?isbn=${isbn}&cnt=1`,
    )
      .then((response) => response.text())
      .then((xml) => parseNdlOpenSearch(xml, isbn13)),
  ]
  const googleKey = env.GOOGLE_BOOKS_API_KEY
  if (googleKey) {
    const key = `key=${encodeURIComponent(googleKey)}`
    providers.push(
      fetchCatalog(
        `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&${key}`,
      )
        .then((response) => response.json())
        .then(async (payload) => {
          const found = parseGoogleBooks(payload, isbn13)
          if (!found) return null
          // The detail endpoint has larger covers; keep the thumbnail if it fails.
          const detail = await fetchCatalog(
            `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(found.sourceId)}?${key}`,
          )
            .then((response) => response.json())
            .catch(() => null)
          const larger = googleCover(record(detail).volumeInfo)
          return larger ? { ...found, coverImageUrl: larger } : found
        }),
    )
  }
  const amazon = amazonCover(isbn13)
  // A failing provider must not block the others or manual entry.
  const results = await Promise.allSettled(providers)
  const merged = mergeProviderRecords(
    isbn13,
    results.map((result) =>
      result.status === 'fulfilled' ? result.value : null,
    ),
  )
  if (!merged) return null
  // Amazon's covers are sharper than the catalogs' scans.
  const cover = await amazon
  return cover ? { ...merged, coverImageUrl: cover } : merged
}
