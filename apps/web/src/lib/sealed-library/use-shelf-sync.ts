import { useCallback, useEffect, useRef } from 'react'

import { onLibraryChange } from '../library-route'
import { onSharedChange } from '../shared-change'
import type { SyncOptions } from './library-vault'

/**
 * Runs `sync` one at a time (a sync asked for meanwhile runs after it):
 * at once when `ready`, a moment after the library or what is shared
 * changes (one write for a burst of edits), and again a while later when
 * one failed or left something out. Undefined `sync`: nothing to sync yet.
 * A new `sync` (the library opened, say) syncs at once again.
 */
export function useShelfSync(
  sync:
    ((options: SyncOptions) => Promise<{ incomplete: boolean }>) | undefined,
) {
  const syncing = useRef<Promise<unknown>>(undefined)
  // Set by the effect below: try the sync again a while later.
  const retryLater = useRef<() => void>(undefined)
  const syncShelf = useCallback(
    async (options: SyncOptions = {}) => {
      if (!sync) return
      // One at a time; a sync asked for meanwhile runs after it.
      const previous = syncing.current ?? Promise.resolve()
      const next = previous.catch(() => undefined).then(() => sync(options))
      syncing.current = next
      // Whoever asked, a sync that failed or left a follower out is tried
      // again (the shelf itself may well be written: see `incomplete`).
      try {
        const { incomplete } = await next
        if (incomplete) retryLater.current?.()
      } catch (cause) {
        retryLater.current?.()
        throw cause
      }
    },
    [sync],
  )
  const ready = sync !== undefined
  useEffect(() => {
    if (!ready) return
    let timer: ReturnType<typeof setTimeout> | undefined
    // A sync that failed (offline, say) is tried again a while later, so a
    // book made private does not stay on the shelf.
    const run = () => {
      clearTimeout(timer)
      syncShelf().catch(() => undefined)
    }
    retryLater.current = () => {
      clearTimeout(timer)
      timer = setTimeout(run, 30_000)
    }
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(run, 3000)
    }
    const stopChanges = onLibraryChange(later)
    const stopListening = onSharedChange(later)
    // At once on opening: a shelf written by an older version may hold
    // books that are private now.
    run()
    return () => {
      clearTimeout(timer)
      retryLater.current = undefined
      stopListening()
      stopChanges()
    }
  }, [ready, syncShelf])
  return syncShelf
}
