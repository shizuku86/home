import { textIn } from '../../../shared/text-of'
import controlText from '../text/control.gen'
import { sendToDevices } from './push-devices'
import type { ApiBindings } from '../bindings'

// Tells the user's iPhones and iPads that おやすみ or おはよう was pressed
// (docs/device-control.md 5), so they shield or free themselves for the
// night with the app closed. Nothing is kept: the sleep records stay
// encrypted, and the server only passes the press on.

export interface SleepPress {
  /** おやすみ (true) or おはよう (false). */
  asleep: boolean
  /** The time the press recorded (ms): a press typed for an hour long ago is not followed. */
  at: number
  /** When the server passed it on (ms): a newer one wins. */
  changedAt: number
}

const say = textIn(controlText)

/** What the notification carries: the press, whose it is, the words shown. */
export function sleepPayload(userId: string, sleep: SleepPress) {
  return {
    aps: {
      alert: sleep.asleep
        ? { title: say('night.title'), body: say('night.body') }
        : { title: say('morning.title'), body: say('morning.body') },
      'content-available': 1,
      'thread-id': 'sleep',
    },
    user: userId,
    sleep,
  }
}

/** Tells the user's devices of the press. */
export const sendSleepPush = (
  env: ApiBindings,
  userId: string,
  sleep: SleepPress,
  send: typeof fetch = fetch,
) => sendToDevices(env, userId, sleepPayload(userId, sleep), 'sleep', send)
