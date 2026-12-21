import { textIn } from '../../../shared/text-of'
import controlText from '../text/control.gen'
import { apnsToken } from './apns-token'
import type { ApiBindings } from '../bindings'

// Tells the user's iPhones and iPads that the devices' hold changed
// (docs/device-control.md 4), so they hold or free themselves with the app
// closed: a visible notification that also wakes the app in the background
// to hold or free the device. Without the APNs key (local, tests, staging)
// nothing is sent.

/** The app (`apns-topic`). */
const TOPIC = 'com.shizuku86.home'
const APNS = 'https://api.push.apple.com/3/device/'

export interface ControlNow {
  controlled: boolean
  changedAt: number
}

const say = textIn(controlText)

/**
 * What the notification carries: the hold, whose it is (the app follows
 * only the signed-in user's), and the words shown.
 */
export function controlPayload(userId: string, control: ControlNow) {
  return {
    aps: {
      alert: control.controlled
        ? { title: say('controlled.title'), body: say('controlled.body') }
        : { title: say('released.title'), body: say('released.body') },
      'content-available': 1,
      // Only the newest one is kept on the screen.
      'thread-id': 'control',
    },
    user: userId,
    control,
  }
}

export async function sendControlPush(
  env: ApiBindings,
  userId: string,
  control: ControlNow,
  send: typeof fetch = fetch,
) {
  if (!env.APNS_PRIVATE_KEY || !env.APNS_KEY_ID) return
  const { results } = await env.DB.prepare(
    `SELECT token FROM push_device WHERE user_id = ?`,
  )
    .bind(userId)
    .all<{ token: string }>()
  if (!results.length) return
  const token = await apnsToken(env.APNS_PRIVATE_KEY, env.APNS_KEY_ID)
  const body = JSON.stringify(controlPayload(userId, control))
  await Promise.all(
    results.map(async (device) => {
      try {
        const response = await send(APNS + device.token, {
          method: 'POST',
          headers: {
            authorization: `bearer ${token}`,
            'apns-topic': TOPIC,
            'apns-push-type': 'alert',
            'apns-priority': '10',
            // A newer change replaces one not yet delivered.
            'apns-collapse-id': 'control',
            'content-type': 'application/json',
          },
          body,
        })
        // The token is no longer the app's (removed, or signed out).
        if (response.status === 410 || (await gone(response)))
          await env.DB.prepare(
            `DELETE FROM push_device WHERE token = ? AND user_id = ?`,
          )
            .bind(device.token, userId)
            .run()
      } catch {
        // Not delivered: the app reads the hold again when it opens.
      }
    }),
  )
}

/** Apple said the token is not one (400 BadDeviceToken). */
async function gone(response: Response) {
  if (response.status !== 400) return false
  const reason = (await response.json().catch(() => ({}))) as {
    reason?: string
  }
  return reason.reason === 'BadDeviceToken'
}
