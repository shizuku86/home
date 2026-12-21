import { chimeSounds } from './alarm'
import type { Alarm } from './alarm'
import type { ClockTimer } from './clock-timer'
import { defaultWakeAlarm, wakeAlarmOf } from './wake-alarm'
import type { WakeAlarm } from './wake-alarm'

import { textOf } from '../text/text'
import clockText from '../../text/clock.gen'

const say = textOf(clockText)
/** A length kept to start a timer with one press. */
export interface TimerPreset {
  id: string
  name: string
  length: number
}

/**
 * The clock's part of the vault: alarms, the wake alarm, running timers
 * and the lengths kept for timers. The vault is encrypted with the user's keys, so every
 * device has the same and the server reads none of it.
 */
export interface ClockData {
  alarms: Alarm[]
  wakeAlarm: WakeAlarm
  timers: ClockTimer[]
  presets: TimerPreset[]
}

export interface ClockVault {
  clock?: unknown
}

const minute = 60_000
export const startingPresets: TimerPreset[] = [3, 5, 10, 25].map((m) => ({
  id: `start-${m}`,
  name: say('clock-data.name', { m }),
  length: m * minute,
}))

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const text = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value : fallback
const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

function alarmOf(value: unknown): Alarm | undefined {
  if (!isRecord(value) || typeof value.id !== 'string') return undefined
  if (typeof value.time !== 'string' || !/^\d\d:\d\d$/.test(value.time))
    return undefined
  const sound = chimeSounds.find((s) => s === value.sound) ?? 'bell'
  return {
    id: value.id,
    time: value.time,
    days: Array.isArray(value.days)
      ? value.days.filter(
          (d): d is number => Number.isInteger(d) && d >= 0 && d <= 6,
        )
      : [],
    date: typeof value.date === 'string' ? value.date : null,
    name: text(value.name),
    sound,
    snoozeMinutes: Math.min(60, Math.max(1, count(value.snoozeMinutes) ?? 5)),
    on: value.on !== false,
    since: count(value.since) ?? 0,
  }
}

function timerOf(value: unknown): ClockTimer | undefined {
  if (!isRecord(value) || typeof value.id !== 'string') return undefined
  const length = count(value.length)
  const left = count(value.left)
  if (length === undefined || left === undefined) return undefined
  return {
    id: value.id,
    name: text(value.name),
    length,
    endsAt: count(value.endsAt) ?? null,
    left,
  }
}

function presetOf(value: unknown): TimerPreset | undefined {
  if (!isRecord(value) || typeof value.id !== 'string') return undefined
  const length = count(value.length)
  return length && length > 0
    ? { id: value.id, name: text(value.name), length }
    : undefined
}

const listOf = <T>(value: unknown, read: (item: unknown) => T | undefined) =>
  Array.isArray(value)
    ? value.map(read).filter((item): item is T => item !== undefined)
    : []

/** The clock as kept in the vault; what cannot be read is left out. */
export function clockOf(vault: ClockVault | object | undefined): ClockData {
  const kept = vault && 'clock' in vault ? vault.clock : undefined
  if (!isRecord(kept))
    return {
      alarms: [],
      wakeAlarm: defaultWakeAlarm,
      timers: [],
      presets: startingPresets,
    }
  return {
    alarms: listOf(kept.alarms, alarmOf),
    wakeAlarm: wakeAlarmOf(kept.wakeAlarm),
    timers: listOf(kept.timers, timerOf),
    presets: Array.isArray(kept.presets)
      ? listOf(kept.presets, presetOf)
      : startingPresets,
  }
}

/**
 * A change of the clock, for `updateVault`: applied to the newest vault,
 * so a change made meanwhile on another device is kept. Undefined when it
 * changes nothing (a timer already stopped elsewhere).
 */
export const clockChange =
  (change: (clock: ClockData) => ClockData | undefined) =>
  <TVault extends object>(vault: TVault): TVault | undefined => {
    const next = change(clockOf(vault))
    return next ? { ...vault, clock: next } : undefined
  }

/** Changes one alarm or timer by id; nothing if it is gone. */
export function changeById<T extends { id: string }>(
  items: T[],
  id: string,
  step: (item: T) => T | null,
): T[] | undefined {
  const index = items.findIndex((item) => item.id === id)
  if (index < 0) return undefined
  const next = step(items[index])
  return next
    ? items.map((item, at) => (at === index ? next : item))
    : items.filter((_, at) => at !== index)
}
