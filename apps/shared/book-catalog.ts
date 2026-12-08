import { inferGenre } from './book-classification'
import type { Contributor } from './book-contributors'
import { groundSuggestion } from './book-series'
import type { SeriesHint } from './book-series'
import {
  inferLabel,
  inferLabelNumber,
  inferSeriesFromCatalog,
} from './book-series-rules'
import { parsePriceCode } from './price-code'

/** What a catalog (openBD, NDL, Google Books) says about one ISBN. */
export interface CatalogRecord {
  isbn13: string
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  coverImageUrl: string | null
  metadataSource: 'openbd' | 'ndl' | 'google_books'
  metadataSourceId: string
  amazonUrl: string
  amazonProductUrl: string | null
  authors: Contributor[]
  seriesHints: SeriesHint[]
}

/**
 * The lookup answer for the registration form: the catalog record with the
 * series, label and genre its clues give, matched against the user's own
 * series. Runs where the user's library is: in the browser once it is
 * encrypted (docs/e2ee-design.md stage 4), so the server never sees it.
 */
export function catalogSuggestion(
  record: CatalogRecord,
  options: {
    priceCode?: string | null
    /** The user's series names, most recently used first. */
    existingSeries: string[]
    /** Contributors of the latest volume of one of the user's series. */
    seriesAuthors: (seriesName: string) => Contributor[]
  },
) {
  const { seriesHints, ...metadata } = record
  const hintsFor = (pattern: RegExp) =>
    seriesHints.filter((hint) => pattern.test(hint.label)).map((h) => h.value)
  const classification = {
    cCode: hintsFor(/Cコード/)[0] ?? null,
    ndc: hintsFor(/分類\(NDC\)/),
    labels: hintsFor(/シリーズ・レーベル/),
  }
  const cCode = parsePriceCode(options.priceCode)?.cCode ?? classification.cCode
  const input = {
    title: metadata.title,
    subtitle: metadata.subtitle,
    publisher: metadata.publisher,
    authors: metadata.authors,
    seriesHints,
    cCode,
    existingSeries: options.existingSeries,
  }
  // From the catalog data only; nothing is guessed.
  const fromCatalog = inferSeriesFromCatalog(input)
  const catalog = fromCatalog && groundSuggestion(input, fromCatalog)
  const suggestion = catalog?.seriesName ? catalog : null
  // A volume of a series the user already has: reuse the curated authors
  // and their roles (原作, 漫画, …) from the latest volume.
  const previousAuthors = suggestion?.seriesName
    ? options.seriesAuthors(suggestion.seriesName)
    : []
  return {
    ...metadata,
    authors: previousAuthors.length > 0 ? previousAuthors : metadata.authors,
    authorsFromSeries: previousAuthors.length > 0,
    // The catalog's own authors, to restore if the user changes the series.
    catalogAuthors: metadata.authors,
    seriesName: suggestion?.seriesName ?? null,
    volumeNumber: suggestion?.volumeNumber ?? null,
    seriesSuggestedBy: suggestion ? ('catalog' as const) : null,
    labelName: inferLabel(input),
    labelNumber: inferLabelNumber(input),
    genre: inferGenre({ ...classification, cCode }),
    classification,
  }
}

export type CatalogSuggestion = ReturnType<typeof catalogSuggestion>
