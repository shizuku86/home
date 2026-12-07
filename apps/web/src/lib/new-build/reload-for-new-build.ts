const reloadedAtKey = 'new-build-reloaded-at'

/** A second failure this soon after reloading is not an old tab: stop. */
const retryAfter = 60_000

/**
 * Reloads the page once, to load the version now deployed. False when it
 * did not: offline, already reloaded a moment ago (so it never loops), or
 * the tab's storage cannot remember that it did.
 */
export function reloadForNewBuild(now = Date.now()) {
  if (!navigator.onLine) return false
  try {
    const last = Number(sessionStorage.getItem(reloadedAtKey))
    if (last && now - last < retryAfter) return false
    sessionStorage.setItem(reloadedAtKey, String(now))
  } catch {
    return false
  }
  location.reload()
  return true
}
