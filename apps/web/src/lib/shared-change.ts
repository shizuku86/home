// Tells the followers sync (sealed-library.tsx) that something it shares
// may have changed, without the sharing code being imported where data is
// written (the sleep records, say).

let listener: (() => void) | undefined

/** Set by the sync while it runs; returns the way to unset it. */
export function onSharedChange(next: () => void) {
  listener = next
  return () => {
    if (listener === next) listener = undefined
  }
}

/** Something followers may see changed: the sync runs a moment later. */
export function sharedChanged() {
  listener?.()
}
