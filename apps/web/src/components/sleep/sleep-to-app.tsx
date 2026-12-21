import { useEffect } from 'react'

import type { AppBridge } from '#/lib/app-bridge'
import { authClient } from '#/lib/auth-client'
import { useKeyring } from '#/lib/keys/keyring-context'
import { appSleepState } from '#/lib/sleep/app-sleep-state'
import { refreshSleep, useSleepToday } from '#/lib/sleep/sleep-today'

/** How often the records are read again for a press on another device. */
const every = 60_000

/**
 * In the Windows app's window and the iOS app's: hands the app the newest
 * sleep record, so おやすみ and おはよう pressed on another device restrict
 * and open this one (docs/windows-app-design.md 4, docs/device-control.md
 * 5). It reads again every minute, with the
 * window hidden too (the app keeps running in the tray); signed out, it
 * tells the app to forget.
 */
export function SleepToApp({ bridge }: { bridge: AppBridge }) {
  const userId = authClient.useSession().data?.user.id
  const signedOut = useKeyring().status === 'signed-out'
  const user = signedOut ? undefined : userId
  const today = useSleepToday(user)

  useEffect(() => {
    if (!user) return
    const timer = setInterval(() => void refreshSleep(user), every)
    return () => clearInterval(timer)
  }, [user])

  // Every read is handed over, the same record too: an おはよう the rules
  // refused as early is asked again.
  useEffect(() => {
    const state = signedOut
      ? null
      : today && appSleepState(today.user, today.recent[0])
    if (state === undefined) return
    bridge.invoke('sleep_changed', { state }).catch(() => undefined)
  }, [bridge, signedOut, today])

  return null
}
