import type { BookContext } from './book-context'
import { writeBook } from './library-entries'
import type { Plan } from './library-entries'
import { answer } from './library-response'
import type { LibraryResponse } from './library-response'

/** A book deleted from `DELETE /books/{id}`. */
export function planRemove(
  id: string,
  { entries }: BookContext,
): Plan<LibraryResponse> {
  const entry = entries.current(id)
  return {
    changes: [writeBook(id, entry.version)],
    result: () => answer(204),
  }
}
