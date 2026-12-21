import type { BookView } from './books/book-view'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
type ListedCopy = Pick<
  BookView['copies'][number],
  'quantity' | 'acquisitionCondition'
> &
  Partial<
    Pick<
      BookView['copies'][number],
      'locationName' | 'purchasePrice' | 'priceStatus'
    >
  >

/**
 * A book as the lists show it: the parts of a {@link BookView} they use,
 * so a follower's shelf (which has no copies or prices) is listed alike.
 */
export type ListedBook = Pick<
  BookView,
  | 'id'
  | 'isbn13'
  | 'title'
  | 'publisher'
  | 'coverImageUrl'
  | 'amazonUrl'
  | 'amazonProductUrl'
  | 'seriesName'
  | 'volumeNumber'
  | 'language'
  | 'tags'
  | 'edition'
> &
  Partial<
    Pick<
      BookView,
      | 'visibility'
      | 'magazine'
      | 'coverApproved'
      | 'label'
      | 'labelNumber'
      | 'readingStatus'
      | 'genres'
      | 'rating'
      | 'locationName'
      | 'temporaryLocation'
      | 'publishedDate'
      | 'createdAt'
      | 'updatedAt'
    >
  > & {
    authors: { name: string; role?: string | null }[]
    copies: ListedCopy[]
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
            error: say('library-cache.error'),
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
