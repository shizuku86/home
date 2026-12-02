/**
 * Values kept in the browser so leaving a page and coming back loses
 * nothing: `session` lives as long as the tab (drafts, choices), `local`
 * across visits (the book list, shown at once and then refreshed).
 *
 * Storage can be missing or full (private windows, quotas), so every call
 * fails quietly and the page works without it.
 */
type Kind = 'session' | 'local'

function storage(kind: Kind) {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage
  } catch {
    return undefined
  }
}

const prefix = 'shizuku86:'

export function readStored<T>(kind: Kind, key: string): T | undefined {
  try {
    const text = storage(kind)?.getItem(prefix + key)
    return text == null ? undefined : (JSON.parse(text) as T)
  } catch {
    return undefined
  }
}

/** Writes the value, or removes it when it is undefined. */
export function writeStored(kind: Kind, key: string, value: unknown) {
  try {
    const target = storage(kind)
    if (!target) return
    if (value === undefined) target.removeItem(prefix + key)
    else target.setItem(prefix + key, JSON.stringify(value))
  } catch {
    // Full or blocked: the page simply does not remember.
  }
}

/** Forgets everything kept for the signed-in user, as on signing out. */
export function clearStored() {
  for (const kind of ['session', 'local'] as const) {
    try {
      const target = storage(kind)
      if (!target) continue
      for (const key of Object.keys(target))
        if (key.startsWith(prefix)) target.removeItem(key)
    } catch {
      // Nothing to clear.
    }
  }
}

/**
 * Book pages seen in this tab, newest first, kept per user. Only the last
 * few are kept, so a long browse never fills the tab's storage.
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

export function removeStored(kind: Kind, key: string) {
  writeStored(kind, key, undefined)
}
