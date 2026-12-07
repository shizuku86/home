import type { ListedBook } from '../library-cache'

/** Scores of a set of books: one shared value, or the spread of several. */
export type RatingSummary =
  | { kind: 'same'; value: number; rated: number }
  | {
      kind: 'spread'
      min: number
      max: number
      average: number
      rated: number
    }

export function summarizeRatings(books: ListedBook[]): RatingSummary | null {
  const scores = books
    .map((book) => book.rating)
    .filter((rating): rating is number => rating != null)
  if (scores.length === 0) return null
  const min = Math.min(...scores)
  const max = Math.max(...scores)
  if (min === max) return { kind: 'same', value: min, rated: scores.length }
  const average =
    Math.round(
      (scores.reduce((sum, value) => sum + value, 0) / scores.length) * 10,
    ) / 10
  return { kind: 'spread', min, max, average, rated: scores.length }
}
