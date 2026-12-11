import { languageOf } from './book-language'
import {
  normalizeBookText,
  normalizePublisher,
} from '../../../../shared/book-text'
import type { BookContext } from './book-context'
import { writeBook } from './library-entries'
import type { Change, Plan } from './library-entries'
import { answer } from '../sealed-records/record-response'
import type { RecordResponse } from '../sealed-records/record-response'
import { ratingOnceRead } from './rating-once-read'
import { refuse } from './refusal'
import {
  authorsOf,
  has,
  normalizeGenres,
  priceOf,
  statusOf,
  str,
  tagsOf,
  visibilityOf,
} from './request-fields'
import type { Body } from './request-fields'
import type { StoredBook } from './stored-book'

/** One change to many books from `POST /books/bulk`. */
export function planBulk(
  body: Body,
  { entries, now }: BookContext,
): Plan<RecordResponse> {
  const ids = body.ids
  const changes = (body.changes ?? {}) as Body
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 1000 ||
    Object.keys(changes).length === 0
  )
    return refuse(400, 'Invalid request')
  const at = now()
  const tagsToAdd = has(changes, 'addTags')
    ? tagsOf(changes.addTags)
    : undefined
  const removeTags = has(changes, 'removeTags')
    ? new Set(tagsOf(changes.removeTags))
    : undefined
  const genres = Array.isArray(changes.genres)
    ? normalizeGenres(changes.genres as string[])
    : undefined
  if (has(changes, 'genres') && !genres) return refuse(400, 'Invalid request')
  const language = has(changes, 'language')
    ? languageOf(changes.language)
    : undefined
  if (has(changes, 'language') && !language)
    return refuse(400, 'Invalid request')
  const authors = has(changes, 'authors')
    ? authorsOf(changes.authors)
    : undefined
  const readingStatus = statusOf(changes.readingStatus)
  const visibility = visibilityOf(changes.visibility)
  if (has(changes, 'visibility') && !visibility)
    return refuse(400, 'Invalid visibility')
  const paid =
    changes.purchasePrice === undefined
      ? undefined
      : priceOf(changes.purchasePrice)
  const planned: Change[] = []
  const live = entries.live()
  for (const id of new Set(ids as string[])) {
    const entry = entries.get(id)
    if (!entry) continue
    const book: StoredBook = {
      ...entry.value,
      copies: entry.value.copies.map((c) => ({ ...c })),
      updatedAt: at,
    }
    if (has(changes, 'temporaryLocation')) {
      const place = normalizeBookText(str(changes, 'temporaryLocation'))
      book.temporaryLocation = place
      book.temporaryLocationAt = place ? at : null
    }
    if (visibility) book.visibility = visibility
    if (has(changes, 'publisher'))
      book.publisher = normalizePublisher(str(changes, 'publisher'))
    if (has(changes, 'label'))
      book.label = normalizeBookText(str(changes, 'label'))
    if (has(changes, 'seriesName'))
      book.seriesName = normalizeBookText(str(changes, 'seriesName'))
    if (readingStatus) book.readingStatus = readingStatus
    if (changes.coverApproved !== undefined)
      book.coverApprovedUrl = changes.coverApproved ? book.coverImageUrl : null
    if (has(changes, 'locationName')) {
      const place = normalizeBookText(str(changes, 'locationName'))
      for (const copy of book.copies) copy.locationName = place
    }
    if (paid) for (const copy of book.copies) Object.assign(copy, paid)
    if (tagsToAdd) book.tags = [...new Set([...book.tags, ...tagsToAdd])]
    if (removeTags) book.tags = book.tags.filter((t) => !removeTags.has(t))
    if (genres) book.genres = genres
    if (language) book.language = language
    if (authors) book.authors = authors.map((author) => ({ ...author }))
    book.ratingTenths = ratingOnceRead(live, id, entry.value, book)
    planned.push(writeBook(id, entry.version, book))
  }
  return {
    changes: planned,
    result: () => answer(200, { updated: planned.length }),
  }
}
