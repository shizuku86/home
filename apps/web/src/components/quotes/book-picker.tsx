import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { useLibraryCache } from '#/lib/library-cache-provider'
import type { ListedBook } from '#/lib/library-cache'
import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'

const say = textOf(quotesText)

/** Books shown at once while searching. */
const shown = 6

/** A book's authors, as the quote keeps them. */
export const authorsOf = (book: ListedBook) =>
  book.authors.map((author) => author.name).join(say('book-picker.join'))

/** Finding a book of the library to quote, by its title or author. */
export function BookPicker({ onPick }: { onPick: (book: ListedBook) => void }) {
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
      <p className="text-sm text-muted-foreground">
        {say('dialog.book-unavailable')}
      </p>
    )
  return (
    <div>
      <label className="block text-sm">
        {say('dialog.book')}
        <input
          className={`${inputClassName} mt-1`}
          placeholder={say('dialog.book-placeholder')}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {query.trim() && library.data && (
        <ul className="mt-2 space-y-1">
          {found.length ? (
            found.map((book) => (
              <li key={book.id}>
                <Button
                  aria-label={say('dialog.book-pick', { title: book.title })}
                  className="h-auto w-full justify-start py-1.5 text-left whitespace-normal"
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    onPick(book)
                    setQuery('')
                  }}
                >
                  <span>
                    {book.title}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {authorsOf(book)}
                    </span>
                  </span>
                </Button>
              </li>
            ))
          ) : (
            <li className="text-sm text-muted-foreground">
              {say('dialog.book-none')}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
