import { useEffect } from 'react'

import type { AppBridge } from '#/lib/app-bridge'
import { authClient } from '#/lib/auth-client'
import {
  refreshControl,
  releaseControlOf,
  useControl,
} from '#/lib/control/control-store'

/** How often the hold is read again for a press on another device. */
const every = 3000

/**
 * In the Windows app's window and the iOS app's web view: hands the app
 * the devices' hold, so 制御する pressed on any device holds this one too
 * (docs/device-control.md). It reads again every few seconds (in Windows
 * with the window hidden too; on iOS while the app is open). When 解除する
 * was pressed on the Windows app's covering screen, the app answers with
 * the hold it freed, and this frees it on the server (a newer 制御する
 * stays). Signed out, the app is told nothing is held.
 */
export function ControlToApp({ bridge }: { bridge: AppBridge }) {
  const user = authClient.useSession().data?.user.id
  const control = useControl(user)

  useEffect(() => {
    if (!user) return
    const timer = setInterval(
      () => void refreshControl(user).catch(() => undefined),
      every,
    )
    return () => clearInterval(timer)
  }, [user])

  useEffect(() => {
    const state = user ? control : null
    if (state === undefined) return
    bridge
      .invoke('control_changed', { state })
      .then((answer) => {
        const release = (answer as { release?: number | null } | null)?.release
        if (user && typeof release === 'number')
          return releaseControlOf(user, release)
      })
      .catch(() => undefined)
  }, [bridge, user, control])

  return null
}
