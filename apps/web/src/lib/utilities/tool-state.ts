import { useSyncExternalStore } from 'react'

const clears = new Set<() => void>()

/**
 * What a tool holds (a formula, a text), kept in this tab while going to
 * another page and back. Never saved: a reload, or another person signing
 * in, starts over.
 */
export function createToolState<T>(initial: T) {
  let state = initial
  const listeners = new Set<() => void>()
  const change = (step: (current: T) => T) => {
    state = step(state)
    for (const listener of listeners) listener()
  }
  clears.add(() => change(() => initial))
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  const useValue = () =>
    useSyncExternalStore(
      subscribe,
      () => state,
      () => initial,
    )
  return { useValue, change }
}

/** Empties every tool: when the person signed in changes. */
export function clearTools() {
  for (const clear of clears) clear()
}
