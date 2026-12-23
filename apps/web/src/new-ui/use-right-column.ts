import { useSyncExternalStore } from 'react'

/** Wide enough for the right column (Tailwind's `lg`). */
const wide = '(min-width: 64rem)'

const subscribe = (listener: () => void) => {
  const query = window.matchMedia(wide)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

/**
 * Whether the right column stands, for a page whose content must be there
 * once only (it listens to the keyboard, or counts), not hidden by CSS.
 */
export const useRightColumn = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(wide).matches,
    () => false,
  )
