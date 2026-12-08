import type { BookContext } from './book-context'
import { writeBook } from './library-entries'
import type { Change, Plan } from './library-entries'
import { answer } from '../sealed-records/record-response'
import type { RecordResponse } from '../sealed-records/record-response'
import { refuse } from './refusal'
import { ratingOf, toTenths } from './request-fields'
import type { Body } from './request-fields'

/** One rating for every read volume of a series (`PUT /books/series/{id}/rating`). */
export function planRateSeries(
  seriesId: string,
  body: Body,
  { entries, now }: BookContext,
): Plan<RecordResponse> {
  const rating = ratingOf(body.rating)
  if (rating === undefined) return refuse(400, 'Invalid request')
  const members = entries
    .live()
    .filter(([, e]) => e.value.seriesName === seriesId)
  if (members.length === 0) return refuse(404, 'Not found')
  const at = now()
  let updated = 0
  const planned: Change[] = []
  for (const [id, entry] of members) {
    const book = entry.value
    if (book.readingStatus !== 'unread') {
      updated++
      planned.push(
        writeBook(id, entry.version, {
          ...book,
          ratingTenths: toTenths(rating),
          updatedAt: at,
        }),
      )
    } else if (book.ratingTenths !== null) {
      // 積読 volumes drop any score they kept, so they take the
      // series' new one when they are read.
      planned.push(
        writeBook(id, entry.version, { ...book, ratingTenths: null }),
      )
    }
  }
  return { changes: planned, result: () => answer(200, { updated }) }
}
