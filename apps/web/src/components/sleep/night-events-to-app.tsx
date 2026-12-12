import { useEffect } from 'react'

import type { AppBridge } from '#/lib/app-bridge'
import { handNightEvents } from '#/lib/night-events/night-events-to-app'
import { sleepRoute } from '#/lib/sleep/sleep-route'

/** How often the app's events are taken. */
const every = 60_000

/**
 * In the Windows app's window: writes the night's events the app keeps
 * (an emergency unlock, the app or its service stopped, the clock set) to
 * the sleep records, once the records are open and every minute after,
 * with the window hidden too (docs/windows-app-design.md 7).
 */
export function NightEventsToApp({ bridge }: { bridge: AppBridge }) {
  const status = sleepRoute.useStatus()

  useEffect(() => {
    if (status !== 'open') return
    let running = false
    const look = () => {
      if (running) return
      running = true
      handNightEvents(bridge)
        .catch(() => undefined)
        .finally(() => (running = false))
    }
    look()
    const timer = setInterval(look, every)
    return () => clearInterval(timer)
  }, [bridge, status])

  return null
}
