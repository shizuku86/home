import { useEffect } from 'react'

import type { AppBridge } from '#/lib/app-bridge'
import { authClient } from '#/lib/auth-client'
import {
  changeControl,
  refreshControl,
  useControl,
} from '#/lib/control/control-store'

/** How often the hold is read again for a press on another device. */
const every = 3000

/**
 * In the Windows app's window: hands the app the devices' hold, so 制御する
 * pressed on any device covers this PC (docs/device-control.md). It reads
 * again every few seconds, with the window hidden too. When 解除する was
 * pressed on the covering screen, the app says so in its answer, and this
 * frees the devices. Signed out, the app is told nothing is held.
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
        if (user && (answer as { release?: boolean } | null)?.release)
          return changeControl(user, false)
      })
      .catch(() => undefined)
  }, [bridge, user, control])

  return null
}
