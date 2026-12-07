import type { SealedStore } from '../sealed-records/sealed-store'
import type { BOOK_KIND } from './stored-book'

/** The parts of the encrypted store the library uses. */
export type LibraryStore = SealedStore<typeof BOOK_KIND>
