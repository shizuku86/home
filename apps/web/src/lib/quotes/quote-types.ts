import type { SealedStore } from '../sealed-records/sealed-store'

// The 名言集 quotes: words read or heard, kept by their collector only
// (docs/quotes.md). A quote is one line or more, each said by someone: a
// dialogue is several lines.

/** The kind of a quote among the space's encrypted items. */
export const QUOTE_KIND = 17

/** The most lines in one quote, and what each field may hold. */
export const quoteLimits = {
  lines: 50,
  speaker: 100,
  text: 2000,
  title: 300,
  author: 200,
  url: 2000,
  where: 200,
} as const

/** One line of a quote: who said it (empty when not known) and what. */
export interface QuoteLine {
  speaker: string
  text: string
}

/** Where a quote is from; every field may be empty. */
export interface QuoteSource {
  /** The book, video or article: its title. */
  title: string
  /** Who wrote or made it. */
  author: string
  /** An http(s) address, or empty. */
  url: string
  /** The book of the library it was picked from, if it was. */
  bookId: string | null
}

/** What a quote holds, as the form gives it and the store keeps it. */
export interface QuoteFields {
  lines: QuoteLine[]
  source: QuoteSource
  /** Where in the source: a page and line, or a time in a video. */
  where: string
}

export interface StoredQuote extends QuoteFields {
  schema: 1
  createdAt: number
  updatedAt: number
}

/** A quote as the page shows it. */
export interface Quote extends QuoteFields {
  id: string
  createdAt: string
  updatedAt: string
}

export type QuotesStore = SealedStore<typeof QUOTE_KIND>
