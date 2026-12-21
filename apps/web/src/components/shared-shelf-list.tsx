import { useState } from 'react'

import { BookList } from '#/components/book-list/book-list'
import { SegmentedControl } from '#/components/ui/segmented-control'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'
import type { ShelfView } from '../../../shared/list-view'
import type { ListedBook } from '#/lib/library-cache'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/**
 * A shelf as others see it: books and magazines apart, as in the owner's
 * library. The choice shows only when the shelf has both.
 */
export function SharedShelfList({
  books,
  view,
  onViewChange,
  ownerView,
}: {
  books: ListedBook[]
  view: BookListView
  onViewChange: (view: BookListView) => void
  /** How the owner has it open for others. */
  ownerView?: ShelfView
}) {
  // As the owner has it open; else as the viewer's own books are.
  const own = useListDefaults('books').defaults
  const magazines = books.filter((book) => book.magazine)
  const others = books.filter((book) => !book.magazine)
  const [kind, setKind] = useState<'books' | 'magazines'>('books')
  const both = magazines.length > 0 && others.length > 0
  const shownKind = both ? kind : magazines.length ? 'magazines' : 'books'
  const defaults = ownerView?.[shownKind] ?? own
  const shown = shownKind === 'books' ? others : magazines
  return (
    <>
      {both && (
        <SegmentedControl
          className="mt-4"
          label={say('library-kind-nav.span')}
          options={[
            {
              value: 'books',
              label: say('shared-shelf-list.label', { length: others.length }),
            },
            {
              value: 'magazines',
              label: say('shared-shelf-list.label-2', {
                length: magazines.length,
              }),
            },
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
