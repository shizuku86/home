import { useSyncExternalStore } from 'react'

// How many times a covering screen (the iOS app's 制御, docs/device-control.md)
// has opened. A ringing alarm's window is opened again each time, so it
// stands over the cover whichever opened first: stopping an alarm is not
// using the app, and a sound with no way to stop it is worse.

let count = 0
const listeners = new Set<() => void>()

/** A covering screen has just opened over everything. */
export function noteCoverOpened() {
  count += 1
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Changes each time a covering screen opens. */
export const useCoverCount = () =>
  useSyncExternalStore(
    subscribe,
    () => count,
    () => 0,
  )
