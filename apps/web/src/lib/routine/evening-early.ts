import { useSyncExternalStore } from 'react'

// The evening begun before its hour, by choice (docs/evening.md): kept
// while the page is open, for that evening alone.

let begun: string | undefined
const listeners = new Set<() => void>()

function set(day: string | undefined) {
  begun = day
  for (const listener of listeners) listener()
}

/** Shows the screens of the evening of `day` now. */
export const beginEvening = (day: string) => set(day)
/** Back to the page: what was done stays done. */
export const leaveEvening = () => set(undefined)

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The day whose evening was begun early. */
export const useBegunEvening = () =>
  useSyncExternalStore(
    subscribe,
    () => begun,
    () => undefined,
  )
