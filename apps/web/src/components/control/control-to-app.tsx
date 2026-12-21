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
  const session = authClient.useSession()
  const user = session.data?.user.id
  // Signed out only when the server said so: a session still being read,
  // or one that could not be read, frees nothing (the device stays as it
  // is).
  const signedOut = !session.isPending && !session.error && !session.data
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
    const state = signedOut ? null : user ? control : undefined
    if (state === undefined) return
    bridge
      .invoke('control_changed', { state, user: state ? user : null })
      .then((answer) => {
        const release = (answer as { release?: number | null } | null)?.release
        if (user && typeof release === 'number')
          return releaseControlOf(user, release)
      })
      .catch(() => undefined)
  }, [bridge, user, control, signedOut])

  return null
}
