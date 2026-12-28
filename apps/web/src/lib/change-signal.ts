/**
 * Tells every part of the page showing the same records that one of them
 * changed some.
 */
export function changeSignal() {
  const listeners = new Set<() => void>()
  return {
    /** Calls `listener` on each change told, until the returned function. */
    listen: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /**
     * Something changed: every part but the one that did it (`own`, its
     * listener), which shows it already, reads again.
     */
    tell: (own: () => void) => {
      for (const listener of listeners) if (listener !== own) listener()
    },
  }
}
