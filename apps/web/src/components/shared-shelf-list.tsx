import { useState } from 'react'

import { BookList } from '#/components/book-list/book-list'
import { SegmentedControl } from '#/components/ui/segmented-control'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'
import type { ListedBook } from '#/lib/library-cache'

/**
 * A shelf as others see it: books and magazines apart, as in the owner's
 * library. The choice shows only when the shelf has both.
 */
export function SharedShelfList({
  books,
  view,
  onViewChange,
}: {
  books: ListedBook[]
  view: BookListView
  onViewChange: (view: BookListView) => void
}) {
  // A shelf is shown as the user's own books are.
  const { defaults } = useListDefaults('books')
  const magazines = books.filter((book) => book.magazine)
  const others = books.filter((book) => !book.magazine)
  const [kind, setKind] = useState<'books' | 'magazines'>('books')
  const both = magazines.length > 0 && others.length > 0
  const shown = both
    ? kind === 'books'
      ? others
      : magazines
    : magazines.length
      ? magazines
      : others
  return (
    <>
      {both && (
        <SegmentedControl
          className="mt-4"
          label="種類"
          options={[
            { value: 'books', label: `本（${others.length}）` },
            { value: 'magazines', label: `雑誌（${magazines.length}）` },
          ]}
          value={kind}
          onChange={setKind}
        />
      )}
      <BookList
        books={shown}
        defaults={defaults}
        shared
        view={view}
        onViewChange={onViewChange}
      />
    </>
  )
}
