import { textIn } from '../../../shared/text-of'
import controlText from '../text/control.gen'
import { sendToDevices } from './push-devices'
import type { ApiBindings } from '../bindings'

// Tells the user's iPhones and iPads that the devices' hold changed
// (docs/device-control.md 4), so they hold or free themselves with the app
// closed.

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

/** Tells the user's devices the hold now. */
export const sendControlPush = (
  env: ApiBindings,
  userId: string,
  control: ControlNow,
  send: typeof fetch = fetch,
) =>
  sendToDevices(env, userId, controlPayload(userId, control), 'control', send)
