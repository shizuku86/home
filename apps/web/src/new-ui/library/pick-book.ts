import type { ListedBook } from '#/lib/library-cache'

/**
 * What pressing a book (its cover, its row) does: its details show in the
 * right column (`onPick`), and narrower, where that column is not beside
 * the page, `openPanel` slides it in from the right. A press with Ctrl,
 * ⌘ or Shift opens the book's page anyway, in a new tab or window as the
 * browser does.
 */
export function pickBook(
  event: React.MouseEvent,
  book: ListedBook,
  onPick: (id: string) => void,
  openPanel: () => void,
) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
    return
  event.preventDefault()
  onPick(book.id)
  openPanel()
}
