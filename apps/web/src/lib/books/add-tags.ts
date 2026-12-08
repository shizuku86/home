import type { BookContext } from './book-context'
import { viewOf } from './book-view'
import { writeBook } from './library-entries'
import type { Plan } from './library-entries'
import { answer } from '../sealed-records/record-response'
import type { RecordResponse } from '../sealed-records/record-response'
import { refuse } from './refusal'
import { tagsOf } from './request-fields'
import type { Body } from './request-fields'
import type { StoredBook } from './stored-book'

/** Tags added to a book from `POST /books/{id}/tags`. */
export function planAddTags(
  id: string,
  body: Body,
  { entries, now }: BookContext,
): Plan<RecordResponse> {
  const entry = entries.current(id)
  const tags = tagsOf(body.tags)
  if (tags.length === 0) return refuse(400, 'Invalid request')
  // Unlike PATCH, nothing is removed: a stale page cannot drop tags.
  const book: StoredBook = {
    ...entry.value,
    tags: [...new Set([...entry.value.tags, ...tags])],
    updatedAt: now(),
  }
  return {
    changes: [writeBook(id, entry.version, book)],
    result: () => answer(200, viewOf(id, book)),
  }
}
