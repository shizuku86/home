// Tells every part of the page showing the morning routine that its plan or
// a morning changed elsewhere on the page.

const listeners = new Set<() => void>()

/** Calls `listener` on each change told, until the returned function. */
export function onRoutineChanged(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The plan was changed, or a morning finished: every part but the one that
 * did it (`own`, its listener), which has read it already, reads again.
 */
export function routineChanged(own: () => void) {
  for (const listener of listeners) if (listener !== own) listener()
}
