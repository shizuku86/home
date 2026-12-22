/**
 * Values kept in the browser so leaving a page and coming back loses
 * nothing: `session` lives as long as the tab (drafts, choices), `local`
 * across visits (the book list, shown at once and then refreshed), and
 * `device` across visits and sign-outs alike: how this device is set up
 * (the text size), nobody's data, so signing out keeps it.
 *
 * Storage can be missing or full (private windows, quotas), so every call
 * fails quietly and the page works without it.
 */
type Kind = 'session' | 'local' | 'device'

function storage(kind: Kind) {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage
  } catch {
    return undefined
  }
}

const prefix = 'shizuku86:'
/** Not under `prefix`, so `clearStored` leaves it. */
const devicePrefix = 'shizuku86-device:'

const keyOf = (kind: Kind, key: string) =>
  (kind === 'device' ? devicePrefix : prefix) + key

export function readStored<T>(kind: Kind, key: string): T | undefined {
  try {
    const text = storage(kind)?.getItem(keyOf(kind, key))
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
    if (value === undefined) target.removeItem(keyOf(kind, key))
    else target.setItem(keyOf(kind, key), JSON.stringify(value))
  } catch {
    // Full or blocked: the page simply does not remember.
  }
}

/**
 * Forgets everything kept for the signed-in user, as on signing out; how
 * the device is set up (`device`) stays.
 */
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
