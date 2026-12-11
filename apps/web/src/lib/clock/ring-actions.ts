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

/**
 * Ends what is sounding: a timer is taken off every device, and a one-time
 * alarm is turned off once it has rung.
 */
export async function stopRinging(ring: Ringing, change: Change) {
  unqueue(ring.key)
  if (ring.kind === 'timer')
    await change((clock) => {
      const timers = changeById(clock.timers, ring.id, () => null)
      return timers && { ...clock, timers }
    })
  else if (ring.once)
    await change((clock) => {
      const alarms = changeById(clock.alarms, ring.id, (alarm) => ({
        ...alarm,
        on: false,
      }))
      return alarms && { ...clock, alarms }
    })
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
  unqueue(ring.key)
  await change((clock) => {
    const timers = changeById(clock.timers, ring.id, (timer) =>
      extendTimer(timer, now, 60_000),
    )
    return timers && { ...clock, timers }
  })
}
