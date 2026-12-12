import { useEffect, useRef } from 'react'

import type { AppBridge } from '#/lib/clock/app-bridge'
import {
  appActionsOf,
  appSnapshot,
  applyAppActions,
} from '#/lib/clock/app-snapshot'
import { clockOf } from '#/lib/clock/clock-data'
import { useClockData } from '#/lib/clock/use-clock-data'
import { useClockRereads } from '#/lib/clock/use-clock-rereads'
import { useKeyring } from '#/lib/keys/keyring-context'

/** How often the app is asked for the changes made in it. */
const every = 5000

/**
 * In the Windows app's window, instead of ringing here: hands the app the
 * decrypted clock whenever it changes (signed out: tells it to forget),
 * and saves in the vault the changes made in the app's ringing window
 * (docs/clock-design.md 4.2).
 */
export function ClockToApp({ bridge }: { bridge: AppBridge }) {
  const { open, user, clock, change, reread } = useClockData()
  const { status, readVault, readVaultVersion } = useKeyring()
  const signedOut = status === 'signed-out'
  useClockRereads(
    open && (clock.alarms.length > 0 || clock.timers.length > 0),
    reread,
  )
  // One at a time, in order: the app takes no older version anyway.
  const line = useRef(Promise.resolve())

  useEffect(() => {
    if (!signedOut && !open) return
    const send = () => {
      line.current = line.current
        .then(async () => {
          if (signedOut) {
            await bridge.invoke('clock_changed', { snapshot: null })
            return
          }
          const version = readVaultVersion()
          if (!user || version === undefined) return
          const actions = appActionsOf(
            await bridge.invoke('clock_changed', {
              snapshot: appSnapshot(user, version, clockOf(readVault())),
            }),
          )
          if (!actions.length) return
          await change((data) => applyAppActions(data, actions, Date.now()))
          await bridge.invoke('clock_actions_done', {
            ids: actions.map((action) => action.id),
          })
        })
        .catch(() => undefined)
    }
    send()
    if (signedOut) return
    const timer = setInterval(send, every)
    return () => clearInterval(timer)
  }, [
    bridge,
    signedOut,
    open,
    user,
    clock,
    change,
    readVault,
    readVaultVersion,
  ])

  return null
}
