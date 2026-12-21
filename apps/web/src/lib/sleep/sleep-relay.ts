import { relaySleep } from '../control/control-api'
import type { Pressed } from './sleep-types'

/**
 * Whether a press, or its taking back, leaves the user asleep, and when
 * (ms): おやすみ shields the iPhones and iPads, おはよう frees them; taking
 * one back does the other. Undefined when there is nothing to tell.
 */
export function sleepAfter(
  pressed: Pressed,
  undone: boolean,
  now = Date.now(),
): { asleep: boolean; at: number } | undefined {
  const { sleptAt, wokeAt } = pressed.record
  const ms = (value: string | null) => (value ? Date.parse(value) : NaN)
  if (pressed.kind === 'created')
    return undone
      ? { asleep: false, at: now }
      : { asleep: true, at: ms(sleptAt) }
  if (!undone) return { asleep: false, at: ms(wokeAt) }
  // An おはよう taken back reopens its night, if it had one.
  return sleptAt ? { asleep: true, at: ms(sleptAt) } : undefined
}

/** Tells the user's iPhones and iPads of the press; a failure is let go. */
export function relayPress(user: string, pressed: Pressed, undone = false) {
  const after = sleepAfter(pressed, undone)
  if (!after || Number.isNaN(after.at)) return
  relaySleep(user, after.asleep, after.at).catch(() => undefined)
}
