// The pages of the new UI as levels, from the left (docs/new-ui.md):
// the menu, the home, a category, a page in it. On a phone the history is
// kept as those levels, so every way back (a swipe, ←, the browser's or the
// device's own back) goes one level up, not to whatever was seen last.

/** Pages whose level above is not the start of their path. */
const parents: Record<string, string> = {
  '/life/foods': '/life/meals',
  '/life/nutrients': '/life/meals',
  '/connect/chatgpt': '/settings',
}

/** The page one level up; none above the home but the menu. */
export function parentOf(pathname: string): string | undefined {
  if (pathname === '/') return undefined
  const [, category, ...rest] = pathname.split('/')
  return parents[pathname] ?? (rest.length ? `/${category}` : '/')
}

/** The pages above, the nearest first. */
export function ancestorsOf(pathname: string): string[] {
  const parent = parentOf(pathname)
  return parent === undefined ? [] : [parent, ...ancestorsOf(parent)]
}

/** The page ← and a swipe go up to: what is before it, when above it. */
export function upFrom(before: string | undefined, pathname: string) {
  return before !== undefined && ancestorsOf(pathname).includes(before)
    ? before
    : parentOf(pathname)
}

/** How the history is changed to open a page. */
export interface Move {
  /** How many entries are gone back first. */
  back: number
  /** Whether the first page put in takes the place of the entry there. */
  replace: boolean
  /** The pages between, put in before the one opened. */
  through: string[]
  /** The page is that entry itself, already there. */
  there: boolean
}

/**
 * How to open `to` from the last page of `stack` (the history's pages, the
 * oldest first; undefined for one not of the new UI), so that what is left
 * before it are the levels above it.
 */
export function moveTo(stack: (string | undefined)[], to: string): Move {
  const last = stack.length - 1
  const at = stack.lastIndexOf(to)
  if (at >= 0)
    return { back: last - at, replace: true, through: [], there: true }
  // A page opened from the home itself goes back to the home.
  if (stack[last] === '/')
    return { back: 0, replace: false, through: [], there: false }
  const above = ancestorsOf(to)
  for (const [index, page] of above.entries()) {
    const found = stack.lastIndexOf(page)
    if (found < 0) continue
    return {
      back: Math.max(0, last - found - 1),
      replace: found < last,
      through: above.slice(0, index).reverse(),
      there: false,
    }
  }
  // Opened without the home before it: in place of the first page here.
  let first = last
  while (first > 0 && stack[first - 1] !== undefined) first--
  return {
    back: last - first,
    replace: true,
    through: above.filter((page) => page !== '/').reverse(),
    there: false,
  }
}

/** Which way the page slides: deeper from the right, up from the left. */
export function slideOf(from: string, to: string) {
  const difference = ancestorsOf(to).length - ancestorsOf(from).length
  return difference > 0 ? 'down' : difference < 0 ? 'up' : undefined
}
