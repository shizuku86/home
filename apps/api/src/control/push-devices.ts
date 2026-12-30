import { apnsToken } from './apns-token'
import type { ApiBindings } from '../bindings'

// Apple's push service (docs/device-control.md 4): a visible notification
// that also wakes the app in the background.

/** The app (`apns-topic`). */
const TOPIC = 'com.shizuku86.home'
const APNS = 'https://api.push.apple.com/3/device/'

/**
 * Sends `payload` to each of the user's iPhones and iPads; a newer one with
 * the same `collapseId` replaces one not yet delivered. Forgets a device
 * Apple says is gone. After `expiresAt` (ms) it is no longer delivered. Without the APNs key (local, tests, staging) nothing
 * is sent.
 */
export async function sendToDevices(
  env: ApiBindings,
  userId: string,
  payload: unknown,
  collapseId: string,
  send: typeof fetch = fetch,
  expiresAt?: number,
) {
  if (!env.APNS_PRIVATE_KEY || !env.APNS_KEY_ID) return
  const { results } = await env.DB.prepare(
    `SELECT token FROM push_device WHERE user_id = ?`,
  )
    .bind(userId)
    .all<{ token: string }>()
  if (!results.length) return
  const token = await apnsToken(env.APNS_PRIVATE_KEY, env.APNS_KEY_ID)
  const body = JSON.stringify(payload)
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
            'apns-collapse-id': collapseId,
            ...(expiresAt !== undefined && {
              'apns-expiration': String(Math.floor(expiresAt / 1000)),
            }),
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
