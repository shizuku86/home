import type { StoredMagazine } from './books/magazine'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../shared/book-classification'

export interface Book {
  id: string
  /** Only in the encrypted library (4.9). */
  visibility?: 'public' | 'private'
  /** A magazine issue (雑誌), only in the encrypted library; books have none. */
  magazine?: StoredMagazine
  isbn13: string | null
  title: string
  publisher: string | null
  coverImageUrl: string | null
  /** The user judged this cover good. */
  coverApproved?: boolean
  amazonUrl: string | null
  amazonProductUrl: string | null
  seriesName: string | null
  volumeNumber: string | null
  /** The imprint, such as `角川文庫`. */
  label?: string | null
  /** The book's number within its label, such as `す-12-01`. */
  labelNumber?: string | null
  language: 'ja' | 'ko' | 'en' | 'other'
  tags: string[]
  edition: string | null
  authors: { name: string; role?: string | null }[]
  copies: {
    quantity: number
    acquisitionCondition: 'unknown' | 'new' | 'used'
    locationName?: string | null
    /** Price paid for one copy, in yen. */
    purchasePrice?: number | null
    /** Why there is no price: none at all, or not known. */
    priceStatus?: 'none' | 'unknown' | null
  }[]
  readingStatus?: ReadingStatus
  genres?: BookGenre[]
  /** The owner's score, 1.0 to 5.0; null while the book is 積読. */
  rating?: number | null
  locationName?: string | null
  /** Where the book is for now, such as `鞄の中`. */
  temporaryLocation?: string | null
  publishedDate?: string | null
  createdAt?: string
  updatedAt?: string
}

// One instance per authenticated session, owned by the React root (never global
// on the Worker). Invalidation detaches in-flight reads before starting a new one.
export function createLibraryCache<T>(
  fetchBooks: () => Promise<T>,
  options: {
    /** Books from the last visit, shown until the fresh ones arrive. */
    initial?: T
    /** Called with each fresh list, to keep it for the next visit. */
    onLoaded?: (data: T) => void
  } = {},
) {
  let snapshot: { data?: T; loading: boolean; error?: string } = {
    data: options.initial,
    loading: true,
  }
  let pending: Promise<void> | undefined
  let generation = 0
  const listeners = new Set<() => void>()
  const publish = (next: typeof snapshot) => {
    snapshot = next
    listeners.forEach((listener) => listener())
  }
  const load = () => {
    if (pending) return pending
    const version = generation
    publish({ ...snapshot, loading: true, error: undefined })
    pending = (async () => {
      try {
        const data = await fetchBooks()
        if (version === generation) {
          publish({ data, loading: false })
          options.onLoaded?.(data)
        }
      } catch {
        if (version === generation)
          publish({
            ...snapshot,
            loading: false,
            error: '蔵書一覧を取得できませんでした。再読み込みしてください。',
          })
      } finally {
        if (version === generation) pending = undefined
      }
    })()
    return pending
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    load,
    invalidate() {
      generation++
      pending = undefined
      publish({ loading: true })
      if (listeners.size) void load()
    },
    /**
     * Reloads while the list stays on screen, such as after registering a
     * book from the list page: the current books are kept until the new ones
     * arrive, so the list (and its scroll position) does not blink away.
     */
    refresh() {
      generation++
      pending = undefined
      return load()
    },
  }
}
