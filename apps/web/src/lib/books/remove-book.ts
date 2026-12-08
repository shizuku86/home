import type { BookContext } from './book-context'
import { writeBook } from './library-entries'
import type { Plan } from './library-entries'
import { answer } from '../sealed-records/record-response'
import type { RecordResponse } from '../sealed-records/record-response'

/** A book deleted from `DELETE /books/{id}`. */
export function planRemove(
  id: string,
  { entries }: BookContext,
): Plan<RecordResponse> {
  const entry = entries.current(id)
  return {
    changes: [writeBook(id, entry.version)],
    result: () => answer(204),
  }
}
