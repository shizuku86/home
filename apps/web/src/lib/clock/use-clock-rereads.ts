import { useEffect } from 'react'

/**
 * Reads the vault again for changes made on other devices: every minute
 * while there is something to ring, and on coming back to the page.
 */
export function useClockRereads(busy: boolean, reread: () => Promise<void>) {
  useEffect(() => {
    if (!busy) return
    const read = () => {
      if (document.visibilityState === 'visible')
        reread().catch(() => undefined)
    }
    const timer = setInterval(read, 60_000)
    document.addEventListener('visibilitychange', read)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [busy, reread])
}
