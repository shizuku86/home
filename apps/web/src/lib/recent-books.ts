import { readStored, writeStored } from './stored'

/**
 * Book pages seen in this tab, newest first, kept per user so coming back
 * to one shows it at once. Only the last few are kept, so a long browse
 * never fills the tab's storage.
 */
const recentBooksLimit = 30

export function rememberBook(owner: string, book: { id: string }) {
  const list = `recent-books:${owner}`
  const ids = (readStored<string[]>('session', list) ?? []).filter(
    (id) => id !== book.id,
  )
  ids.unshift(book.id)
  for (const old of ids.splice(recentBooksLimit))
    writeStored('session', `book:${owner}:${old}`, undefined)
  writeStored('session', list, ids)
  writeStored('session', `book:${owner}:${book.id}`, book)
}

export function forgetBook(owner: string, id: string) {
  const list = `recent-books:${owner}`
  writeStored('session', `book:${owner}:${id}`, undefined)
  writeStored(
    'session',
    list,
    (readStored<string[]>('session', list) ?? []).filter((item) => item !== id),
  )
}
