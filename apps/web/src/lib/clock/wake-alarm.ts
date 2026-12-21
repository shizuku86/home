import { chimeSounds } from './alarm'
import type { ChimeSound } from './alarm'

import { textOf } from '../text/text'
import clockText from '../../text/clock.gen'

const say = textOf(clockText)
/**
 * The wake alarm (docs/clock-design.md 5). It has no time of its own: it
 * rings `minutesBefore` the wake time of the night restriction, while
 * asleep and before おはよう. For now only the Windows app rings it.
 */
export interface WakeAlarm {
  on: boolean
  minutesBefore: number
  sound: ChimeSound
  snoozeMinutes: number
  /** When it was turned on or changed (ms): nothing earlier rings. */
  since: number
}

/** The choices of how long before the wake time it rings. */
export const minutesBeforeChoices = [0, 5, 10, 15, 20, 30, 45, 60] as const
/** The most minutes before the wake time the app takes. */
const mostMinutesBefore = 120

export const defaultWakeAlarm: WakeAlarm = {
  on: false,
  minutesBefore: 0,
  sound: 'bell',
  snoozeMinutes: 5,
  since: 0,
}

const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

/** The wake alarm as kept in the vault; what cannot be read is the default. */
export function wakeAlarmOf(value: unknown): WakeAlarm {
  if (typeof value !== 'object' || value === null) return defaultWakeAlarm
  const kept = value as Record<string, unknown>
  const minutes = count(kept.minutesBefore) ?? 0
  return {
    on: kept.on === true,
    minutesBefore: Math.min(
      mostMinutesBefore,
      Math.max(0, Math.round(minutes)),
    ),
    sound: chimeSounds.find((s) => s === kept.sound) ?? 'bell',
    snoozeMinutes: Math.min(60, Math.max(1, count(kept.snoozeMinutes) ?? 5)),
    since: count(kept.since) ?? 0,
  }
}

/** What the list says of when it rings. */
export function wakeAlarmText(alarm: WakeAlarm) {
  return alarm.minutesBefore === 0
    ? say('wake-alarm.message')
    : say('wake-alarm.message-2', { minutesBefore: alarm.minutesBefore })
}
