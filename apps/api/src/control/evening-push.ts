import { BED_HOUR, LIGHTS_HOUR, eveningOf } from '../../../shared/evening-hours'
import { textIn } from '../../../shared/text-of'
import controlText from '../text/control.gen'
import { sendToDevices } from './push-devices'
import type { ApiBindings } from '../bindings'

// Tells every iPhone and iPad with the app that the evening's hour has come
// (docs/evening.md), so they shield themselves with the app closed. The
// server knows only the hour: whether it is done already, or the user is
// asleep, the app and its page decide.

const say = textIn(controlText)

/** What the notification at `at` (ms) carries; undefined at other hours. */
export function eveningPayload(userId: string, at: number) {
  const evening = eveningOf(at)
  const bed = at >= evening.at(BED_HOUR)
  if (at < evening.at(LIGHTS_HOUR)) return undefined
  return {
    aps: {
      alert: bed
        ? { title: say('bed.title'), body: say('bed.body') }
        : { title: say('lights.title'), body: say('lights.body') },
      'content-available': 1,
      // Shown over the app in use, without a sound: with home swiped away
      // it is all the notification does. That lights the screen of someone
      // asleep before 23:00 is accepted.
      'thread-id': 'evening',
    },
    user: userId,
    evening: { until: evening.until },
  }
}

/** Tells the devices of every user, at the hour the job was due (`at`). */
export async function sendEveningPush(
  env: ApiBindings,
  at: number,
  send: typeof fetch = fetch,
) {
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT user_id FROM push_device`,
  ).all<{ user_id: string }>()
  const evening = eveningOf(at)
  const bedAt = evening.at(BED_HOUR)
  // One not delivered in its time is of no use, and is dropped.
  const expiresAt = at < bedAt ? bedAt : evening.until
  await Promise.all(
    results.map(async ({ user_id }) => {
      const payload = eveningPayload(user_id, at)
      if (payload)
        await sendToDevices(env, user_id, payload, 'evening', send, expiresAt)
    }),
  )
}
