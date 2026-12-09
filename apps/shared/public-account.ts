import type { ShelfView } from './list-view'

// A public account's page as the API answers it (`GET /api/v1/public/{handle}`,
// docs/accounts-design.md A3) and portfolio.shizuku86.com shows it.

export interface PublicAccount {
  handle: string
  name: string
  bio: string
  /** Changes with each new icon; null without one. */
  iconVersion: number | null
  books: PublicBook[]
  /**
   * How the owner has the shelf open for others (its sort and grouping).
   * Answers from before it came lack it.
   */
  view?: ShelfView
}

export interface PublicBook {
  title: string
  subtitle: string | null
  authors: string[]
  seriesName: string | null
  volumeNumber: string | null
  publisher: string | null
  coverImageUrl: string | null
  tags: string[]
  readingStatus: string
  rating: number | null
  isbn13: string | null
  label: string | null
  labelNumber: string | null
  genres: string[]
  language: string | null
  publishedDate: string | null
  addedOn: string | null
  /** A magazine issue (雑誌): its 雑誌コード and 号. Books have none. */
  magazine: PublicMagazine | null
}

export interface PublicMagazine {
  code: string
  year: number
  issue: number
  week: number | null
  extra: boolean
}
