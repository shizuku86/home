import { SealedEntries } from '../sealed-records/sealed-entries'
import type {
  SealedChange,
  SealedEntry,
  SealedPlan,
} from '../sealed-records/sealed-entries'
import { LibraryTampered } from './library-tampered'
import type { LibraryStore } from './library-store'
import { refuse } from './refusal'
import { BOOK_KIND, parseStored } from './stored-book'
import type { StoredBook } from './stored-book'

export type Entry = SealedEntry<StoredBook, typeof BOOK_KIND>
export type Change = SealedChange<StoredBook, typeof BOOK_KIND>
export type Plan<T> = SealedPlan<StoredBook, typeof BOOK_KIND, T>

/** The books of one library, kept as every kind of record is. */
export class LibraryEntries extends SealedEntries<
  StoredBook,
  typeof BOOK_KIND
> {
  constructor(store: LibraryStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [BOOK_KIND],
      parse: (json) => parseStored(json),
      tampered: () =>
        new LibraryTampered(
          'the stored library does not match its signed index',
        ),
    })
  }

  /** The book a request names; refused with 404 when there is none. */
  current(id: string): Entry {
    return this.get(id) ?? refuse(404, 'Not found')
  }
}

/** A book written over the version read (deleted without `book`). */
export const writeBook = (
  id: string,
  expectedVersion: bigint,
  book?: StoredBook,
): Change => ({ id, kind: BOOK_KIND, expectedVersion, value: book })
