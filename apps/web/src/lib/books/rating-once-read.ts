import { canRate } from '../../../../shared/book-classification'
import { seriesRatingTenths } from './library-queries'
import type { Entry } from './library-entries'
import type { StoredBook } from './stored-book'

/**
 * The score a book has after a change (in tenths). A manga volume that
 * has just been read, unrated and still in its series, takes the score
 * most read volumes of the series share; any other keeps its own. The
 * same whether it is read on its own page or with others at once.
 */
export function ratingOnceRead(
  live: [string, Entry][],
  id: string,
  before: StoredBook,
  after: StoredBook,
): number | null {
  if (
    !canRate(before.readingStatus) &&
    canRate(after.readingStatus) &&
    before.ratingTenths === null &&
    after.ratingTenths === null &&
    after.genres.includes('manga') &&
    before.seriesName &&
    after.seriesName === before.seriesName
  )
    return seriesRatingTenths(live, before.seriesName, id)
  return after.ratingTenths
}
