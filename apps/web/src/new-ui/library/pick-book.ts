import type { ListedBook } from '#/lib/library-cache'

/** Wide enough for the right column (Tailwind's `lg`), where a book's details show. */
const wide = '(min-width: 64rem)'

/**
 * What pressing a book (its cover, its row) does: where the right column
 * stands, its details show there (`onPick`); narrower, the link goes on
 * to the book's page as usual. A press with Ctrl, ⌘ or Shift opens the
 * page anyway, in a new tab or window as the browser does.
 */
export function pickBook(
  event: React.MouseEvent,
  book: ListedBook,
  onPick: (id: string) => void,
) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
    return
  if (!window.matchMedia(wide).matches) return
  event.preventDefault()
  onPick(book.id)
}
