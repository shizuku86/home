/**
 * The pages seen in this tab, by their place in the history: so ← can
 * step back to the page before when it is the page ← names, rather than
 * open that page anew. Opened anew, each ← added a page to the history,
 * and going back (a phone's swipe) went between the two pages for ever.
 */
const seen = new Map<number, string>()

/** Notes the page at `index` in the history. */
export function noteSeen(index: number, pathname: string) {
  seen.set(index, pathname)
}

/** How ← reaches `to` from the page at `index`. */
export function backWay(index: number, to: string): 'back' | 'replace' {
  return index > 0 && seen.get(index - 1) === to ? 'back' : 'replace'
}
