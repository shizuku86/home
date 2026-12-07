/** The largest copy accepted, and the most books in it. */
export const maxShelfBytes = 1024 * 1024
export const maxShelfBooks = 5000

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
