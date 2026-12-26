import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Search } from 'lucide-react'

import { BookCover } from '#/components/book-cover'
import { authorsOf } from '#/components/quotes/book-picker'
import type { ListedBook } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { cn } from '#/lib/utils'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'

const old = textOf(quotesText)

/** Books shown at once while searching. */
const shown = 6

/**
 * Finding a book of the library to quote, by its title or author: the
 * books found are listed under the box with their covers, and pressing
 * one picks it (as the old quote form's `BookPicker`).
 */
export function QuoteBookPicker({
  onPick,
}: {
  onPick: (book: ListedBook) => void
}) {
  const cache = useLibraryCache()
  const library = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot,
    cache.getSnapshot,
  )
  // The list is shared with the library pages: read only when not yet.
  useEffect(() => {
    if (!library.data) void cache.load()
  }, [cache, library.data])
  const [query, setQuery] = useState('')
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length || !library.data) return []
    return library.data
      .filter((book) => {
        const text = `${book.title}\n${authorsOf(book)}`.toLowerCase()
        return words.every((word) => text.includes(word))
      })
      .slice(0, shown)
  }, [query, library.data])
  if (library.error && !library.data)
    return (
      <p className="text-n-xs text-n-muted">{old('dialog.book-unavailable')}</p>
    )
  return (
    <div>
      <label className="grid gap-1 text-n-xs font-bold text-n-muted">
        {old('dialog.book')}
        <span className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <input
            type="search"
            placeholder={old('dialog.book-placeholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={cn(newFieldLook, 'w-full pl-9 font-normal')}
          />
        </span>
      </label>
      {query.trim() && library.data && (
        <ul className="mt-2 overflow-hidden rounded-md border border-n-line">
          {found.length ? (
            found.map((book) => (
              <li
                key={book.id}
                className="border-b border-n-line last:border-0"
              >
                <button
                  type="button"
                  aria-label={old('dialog.book-pick', { title: book.title })}
                  onClick={() => {
                    onPick(book)
                    setQuery('')
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent"
                >
                  <span className="flex aspect-[2/3] w-8 shrink-0 overflow-hidden rounded-sm border border-n-line bg-n-surface">
                    <BookCover
                      book={book}
                      iconClassName="size-4 text-n-muted"
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-n-sm font-bold">
                      {book.title}
                    </span>
                    <span className="block truncate text-n-xs text-n-muted">
                      {authorsOf(book)}
                    </span>
                  </span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-n-sm text-n-muted">
              {old('dialog.book-none')}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
