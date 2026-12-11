import type { ClockData } from './clock-data'
import { changeById } from './clock-data'
import { extendTimer } from './clock-timer'
import { updateClock } from './clock-store'
import type { Ringing } from './clock-store'

type Change = (
  step: (clock: ClockData) => ClockData | undefined,
) => Promise<void>

const unqueue = (key: string) =>
  updateClock((state) => ({
    ...state,
    ringing: state.ringing.filter((ring) => ring.key !== key),
  }))

/** The vault change that ends `ring` there, if it needs one. */
function ending(ring: Ringing) {
  if (ring.kind === 'timer')
    return (clock: ClockData) => {
      const timers = changeById(clock.timers, ring.id, () => null)
      return timers && { ...clock, timers }
    }
  if (ring.once)
    return (clock: ClockData) => {
      const alarms = changeById(clock.alarms, ring.id, (alarm) => ({
        ...alarm,
        on: false,
      }))
      return alarms && { ...clock, alarms }
    }
  return undefined
}

/**
 * Ends what is sounding: a timer is taken off every device, and a one-time
 * alarm is turned off once it has rung. It goes quiet only once that is
 * saved; failing, it keeps sounding to be tried again (the error is
 * thrown for the window to show).
 */
export async function stopRinging(ring: Ringing, change: Change) {
  const step = ending(ring)
  if (step) await change(step)
  unqueue(ring.key)
}

/**
 * Rung ten minutes unanswered: quiet here at once, and ended in the vault
 * if it can be (a timer left there rings again on the next look).
 */
export async function giveUp(ring: Ringing, change: Change) {
  unqueue(ring.key)
  const step = ending(ring)
  if (step) await change(step)
}

/** Rings again after the alarm's snooze, on this device. */
export function snooze(ring: Ringing, now: number) {
  unqueue(ring.key)
  updateClock((state) => ({
    ...state,
    snoozed: {
      ...state.snoozed,
      [ring.id]: now + ring.snoozeMinutes * 60_000,
    },
  }))
}

/** 1分延ばす: the timer rings again a minute from now, on every device. */
export async function extend(ring: Ringing, change: Change, now: number) {
  await change((clock) => {
    const timers = changeById(clock.timers, ring.id, (timer) =>
      extendTimer(timer, now, 60_000),
    )
    return timers && { ...clock, timers }
  })
  unqueue(ring.key)
}
