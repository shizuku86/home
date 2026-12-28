import { inNewUi } from '../new-ui-paths'

/**
 * The pages of this tab by their place in the history, which the browser
 * does not tell. Kept for the tab, as the history is, over a reload.
 */
const kept = 'home:pages'

let pages: string[] | undefined

function read() {
  if (pages) return pages
  pages = []
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(kept) ?? '[]')
    if (Array.isArray(value))
      pages = value.map((page) => (typeof page === 'string' ? page : ''))
  } catch {
    // Not readable: as if nothing was seen before.
  }
  return pages
}

export function noteSeen(index: number, pathname: string) {
  const seen = read()
  while (seen.length < index) seen.push('')
  seen[index] = pathname
  try {
    sessionStorage.setItem(kept, JSON.stringify(seen))
  } catch {
    // Kept in this page alone.
  }
}

/** The pages up to `index`; undefined for one unknown or not of the new UI. */
export const seenUpTo = (index: number) =>
  Array.from({ length: index + 1 }, (_, at) => {
    const page = read().at(at)
    return page && inNewUi(page) ? page : undefined
  })
