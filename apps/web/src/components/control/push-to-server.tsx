import { useEffect } from 'react'

import type { AppBridge } from '#/lib/app-bridge'
import { authClient } from '#/lib/auth-client'
import { registerPushDevice } from '#/lib/control/control-api'

/** The user and token registered since the page loaded. */
let registered: string | undefined

/** How often the app is asked for its token until it has one. */
const every = 10_000

/**
 * In the iOS app's web view: registers the device's push token on the
 * server for the signed-in user, so the devices' hold reaches it with the
 * app closed (docs/device-control.md 4). Once per token and user each time
 * the page loads (a token Apple gave again is registered again).
 */
export function PushToServer({ bridge }: { bridge: AppBridge }) {
  const user = authClient.useSession().data?.user.id

  useEffect(() => {
    if (!user) {
      // Signed out, the app gives its token up: register it again after.
      registered = undefined
      return
    }
    let done = false
    const ask = async () => {
      if (done) return
      const answer = (await bridge.invoke('push_token')) as {
        token?: string | null
      } | null
      const token = answer?.token
      if (!token) return
      if (registered !== `${user}:${token}`) {
        await registerPushDevice(user, token)
        registered = `${user}:${token}`
      }
      done = true
    }
    void ask().catch(() => undefined)
    const timer = setInterval(() => void ask().catch(() => undefined), every)
    return () => clearInterval(timer)
  }, [bridge, user])

  return null
}
