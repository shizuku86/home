import { useSyncExternalStore } from 'react'

import { readStored, writeStored } from '#/lib/stored'
import { parseTextSize, standardTextSize } from './text-size'
import type { TextSize } from './text-size'

// The text size is how this device is set up, not anyone's data: a phone
// and a computer may want different sizes, and signing out keeps it
// (`device`). Every frame on the page follows a change at once.

const key = 'new-ui:text-size'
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

/** Chooses the text size for this device. */
export function chooseTextSize(size: TextSize) {
  writeStored('device', key, size)
  for (const listener of listeners) listener()
}

/** The text size chosen on this device. */
export function useTextSize() {
  return useSyncExternalStore(
    subscribe,
    () => parseTextSize(readStored('device', key)),
    // The server draws the standard size; the device's follows at once.
    () => standardTextSize,
  )
}
