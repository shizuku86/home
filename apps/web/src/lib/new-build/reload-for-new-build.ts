const reloadedAtKey = 'new-build-reloaded-at'

/** A second failure this soon after reloading is not an old tab: stop. */
const retryAfter = 60_000

/** What the reload needs from the browser; given in tests. */
export interface ReloadEnv {
  online: boolean
  storage: Pick<Storage, 'getItem' | 'setItem'>
  reload: () => void
  now: number
}

function browserEnv(): ReloadEnv {
  return {
    online: navigator.onLine,
    // A getter: reading `sessionStorage` itself throws where it is blocked.
    get storage() {
      return sessionStorage
    },
    reload: () => location.reload(),
    now: Date.now(),
  }
}

/**
 * Reloads the page once, to load the version now deployed. False when it
 * did not: offline, already reloaded a moment ago (so it never loops), or
 * the tab's storage cannot remember that it did.
 */
export function reloadForNewBuild(env: ReloadEnv = browserEnv()) {
  if (!env.online) return false
  try {
    const last = Number(env.storage.getItem(reloadedAtKey))
    if (last && env.now - last < retryAfter) return false
    env.storage.setItem(reloadedAtKey, String(env.now))
  } catch {
    return false
  }
  env.reload()
  return true
}
