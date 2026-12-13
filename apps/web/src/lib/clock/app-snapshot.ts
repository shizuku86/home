import type { ClockData } from './clock-data'

/** The longest name handed over: the app takes no longer. */
const longestName = 100

/**
 * What the Windows app is handed (`clock_changed`): the alarms, the wake
 * alarm and the running timers, with the vault's version so it takes
 * nothing older.
 */
export function appSnapshot(user: string, version: bigint, clock: ClockData) {
  return {
    user,
    version: version.toString(),
    alarms: clock.alarms.map((alarm) => ({
      id: alarm.id,
      time: alarm.time,
      days: alarm.days,
      date: alarm.date,
      name: alarm.name.slice(0, longestName),
      sound: alarm.sound,
      snoozeMinutes: alarm.snoozeMinutes,
      on: alarm.on,
      since: alarm.since,
    })),
    wakeAlarm: clock.wakeAlarm,
    timers: clock.timers.map((timer) => ({
      id: timer.id,
      name: timer.name.slice(0, longestName),
      endsAt: timer.endsAt,
    })),
  }
}

/** A change made in the app's ringing window, for the vault. */
export type AppAction =
  | { id: string; kind: 'stopTimer'; timer: string }
  | { id: string; kind: 'timerEndsAt'; timer: string; endsAt: number }
  | { id: string; kind: 'alarmOff'; alarm: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** The changes the app gave back; anything else is left out. */
export function appActionsOf(value: unknown): AppAction[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is AppAction => {
    if (!isRecord(item) || typeof item.id !== 'string') return false
    if (item.kind === 'stopTimer') return typeof item.timer === 'string'
    if (item.kind === 'timerEndsAt')
      return typeof item.timer === 'string' && Number.isFinite(item.endsAt)
    if (item.kind === 'alarmOff') return typeof item.alarm === 'string'
    return false
  })
}

/**
 * The clock with the app's changes made; one to an item no longer there
 * does nothing. Undefined when nothing changes.
 */
export function applyAppActions(
  clock: ClockData,
  actions: AppAction[],
  now: number,
): ClockData | undefined {
  let next = clock
  for (const action of actions) {
    if (action.kind === 'stopTimer')
      next = {
        ...next,
        timers: next.timers.filter((timer) => timer.id !== action.timer),
      }
    else if (action.kind === 'timerEndsAt')
      next = {
        ...next,
        timers: next.timers.map((timer) =>
          timer.id === action.timer
            ? {
                ...timer,
                endsAt: action.endsAt,
                left: Math.max(0, action.endsAt - now),
              }
            : timer,
        ),
      }
    else
      next = {
        ...next,
        alarms: next.alarms.map((alarm) =>
          alarm.id === action.alarm ? { ...alarm, on: false } : alarm,
        ),
      }
  }
  return JSON.stringify(next) === JSON.stringify(clock) ? undefined : next
}
