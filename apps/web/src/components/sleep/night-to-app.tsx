import { useEffect } from 'react'

import type { AppBridge } from '#/lib/app-bridge'
import { handNightEvents } from '#/lib/night-events/night-events-to-app'
import { handNightSettings } from '#/lib/night-settings/night-settings-to-app'
import { sleepRoute } from '#/lib/sleep/sleep-route'

/** How often the app is looked at. */
const every = 60_000

/**
 * In the Windows app's window, once the records are open and every minute
 * after, with the window hidden too: hands the app the night settings
 * saved on any device, and writes the night's events the app keeps (an
 * emergency unlock, the app or its service stopped, the clock set) to the
 * sleep records (docs/windows-app-design.md 4 and 7).
 */
export function NightToApp({ bridge }: { bridge: AppBridge }) {
  const status = sleepRoute.useStatus()

  useEffect(() => {
    if (status !== 'open') return
    let running = false
    const look = () => {
      if (running) return
      running = true
      // Each on its own: one failing does not hold up the other.
      Promise.allSettled([
        handNightSettings(bridge),
        handNightEvents(bridge),
      ]).finally(() => (running = false))
    }
    look()
    const timer = setInterval(look, every)
    return () => clearInterval(timer)
  }, [bridge, status])

  return null
}
