import { useSyncExternalStore } from 'react'

import { idleStopwatch } from './stopwatch'
import type { Stopwatch } from './stopwatch'
import type { ChimeSound } from './alarm'

/** Something sounding now, in the order it began. */
export interface Ringing {
  key: string
  kind: 'alarm' | 'timer'
  id: string
  name: string
  sound: ChimeSound
  snoozeMinutes: number
  /** A one-time alarm: turned off once it has rung. */
  once: boolean
  /** When it was to ring. */
  due: number
  /**
   * When it began to sound here, first in line (null while it waits
   * behind another): it stops by itself ten minutes on.
   */
  startedAt: number | null
}

/** An alarm the page could not sound in time (the tab was asleep). */
export interface Missed {
  key: string
  name: string
  at: number
}

/**
 * What this tab alone keeps of the clock: the stopwatch, what is sounding,
 * alarms snoozed here, and alarms missed. Not saved; a reload starts over
 * (the alarms and timers themselves are in the vault).
 */
export interface ClockState {
  stopwatch: Stopwatch
  ringing: Ringing[]
  /** Alarm id → when it rings again. */
  snoozed: Record<string, number>
  missed: Missed[]
}

const empty: ClockState = {
  stopwatch: idleStopwatch,
  ringing: [],
  snoozed: {},
  missed: [],
}

let state = empty
const listeners = new Set<() => void>()

export function updateClock(change: (current: ClockState) => ClockState) {
  const next = change(state)
  if (next === state) return
  state = next
  for (const listener of listeners) listener()
}

export const readClock = () => state

/** The first in line begins to sound now, if it has not yet. */
export function startFirst(current: ClockState, now: number): ClockState {
  const first = current.ringing.at(0)
  const rest = current.ringing.slice(1)
  return first?.startedAt === null
    ? { ...current, ringing: [{ ...first, startedAt: now }, ...rest] }
    : current
}

/** Back to nothing: when the person signing in changes. */
export function clearClock() {
  updateClock(() => empty)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useClock = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )
