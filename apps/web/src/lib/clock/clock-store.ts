import { useSyncExternalStore } from 'react'

import { idleStopwatch } from './stopwatch'
import type { Stopwatch } from './stopwatch'
import type { ClockTimer } from './clock-timer'

/**
 * The stopwatch and the timers of this tab. They live outside any page, so
 * they keep going while another page is open; they are not saved, and a
 * reload starts them over.
 */
export interface ClockState {
  stopwatch: Stopwatch
  timers: ClockTimer[]
}

let state: ClockState = { stopwatch: idleStopwatch, timers: [] }
const listeners = new Set<() => void>()

export function updateClock(change: (current: ClockState) => ClockState) {
  const next = change(state)
  if (next === state) return
  state = next
  for (const listener of listeners) listener()
}

/** Back to nothing: when the person signing in changes. */
export function clearClock() {
  updateClock(() => ({ stopwatch: idleStopwatch, timers: [] }))
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useClock = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )
