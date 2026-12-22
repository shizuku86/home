import { useCallback, useSyncExternalStore } from 'react'

import { authClient } from '#/lib/auth-client'
import { readStored, writeStored } from '#/lib/stored'
import { parseTextSize, standardTextSize } from './text-size'
import type { TextSize } from './text-size'

// The text size is kept on this device, for each person: a phone and a
// computer may want different sizes. Every frame on the page follows a
// change at once.

const key = (user: string) => `new-ui:text-size:${user}`
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab's change follows here too.
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/** The text size chosen on this device, and choosing another. */
export function useTextSize() {
  const user = authClient.useSession().data?.user.id
  const size = useSyncExternalStore(
    subscribe,
    () =>
      user ? parseTextSize(readStored('local', key(user))) : standardTextSize,
    // The server draws the standard size; the device's follows at once.
    () => standardTextSize,
  )
  const choose = useCallback(
    (next: TextSize) => {
      if (!user) return
      writeStored('local', key(user), next)
      for (const listener of listeners) listener()
    },
    [user],
  )
  return { size, choose }
}
