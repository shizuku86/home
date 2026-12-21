import type { NightEvent } from './night-event'

import { textOf } from '../text/text'
import nightEventsText from '../../text/night-events.gen'

const say = textOf(nightEventsText)
// What followers and the owner see of the night's events
// (docs/windows-app-design.md 12): a mark on the day, not the events
// themselves (no reasons, no exact clock settings).

export type NightMark =
  /** An emergency unlock opened, for `minutes`. */
  | { kind: 'unlock'; at: string; minutes: number }
  /** The records were cut off: the app or its service stopped. */
  | { kind: 'cutOff'; at: string }
  /** The PC's clock was set. */
  | { kind: 'clockSet'; at: string }

/** The most marks shared (about three months of nights, many each). */
export const SHARED_MARKS = 500

/** The PC's local time as an instant (read in this browser's zone). */
function instantOf(local: string) {
  const at = new Date(local)
  return Number.isNaN(at.getTime()) ? undefined : at.toISOString()
}

/** The marks of the events (the newest first). */
export function marksOf(events: NightEvent[]): NightMark[] {
  const marks = events.flatMap((event): NightMark[] => {
    switch (event.kind) {
      case 'unlocked': {
        const at = instantOf(event.at)
        const until = instantOf(event.until)
        if (!at || !until) return []
        const minutes = Math.max(
          0,
          Math.round((Date.parse(until) - Date.parse(at)) / 60_000),
        )
        return [{ kind: 'unlock', at, minutes }]
      }
      case 'appEnded':
      case 'serviceStopped': {
        const at = instantOf(event.at)
        return at ? [{ kind: 'cutOff', at }] : []
      }
      case 'serviceGap': {
        const at = instantOf(event.from)
        return at ? [{ kind: 'cutOff', at }] : []
      }
      case 'clockChanged': {
        const at = instantOf(event.from)
        return at ? [{ kind: 'clockSet', at }] : []
      }
      default:
        return []
    }
  })
  return marks.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

/** The marks shared, if `value` holds them (any not well formed left out). */
export function parseMarks(value: unknown): NightMark[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, SHARED_MARKS).flatMap((mark: unknown): NightMark[] => {
    if (typeof mark !== 'object' || mark === null) return []
    const { kind, at, minutes } = mark as Record<string, unknown>
    if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) return []
    if (kind === 'cutOff' || kind === 'clockSet') return [{ kind, at }]
    if (
      kind === 'unlock' &&
      typeof minutes === 'number' &&
      Number.isInteger(minutes) &&
      minutes >= 0
    )
      return [{ kind, at, minutes }]
    return []
  })
}

/** One line for the marks, e.g. 「緊急解除 1 回（15 分）・記録が途絶えた区間あり」. */
export function marksText(marks: NightMark[]): string | undefined {
  const unlocks = marks.filter((m) => m.kind === 'unlock')
  const parts: string[] = []
  if (unlocks.length) {
    const minutes = unlocks.reduce((sum, m) => sum + m.minutes, 0)
    parts.push(say('night-marks.push', { length: unlocks.length, minutes }))
  }
  if (marks.some((m) => m.kind === 'cutOff'))
    parts.push(say('night-marks.push-2'))
  if (marks.some((m) => m.kind === 'clockSet'))
    parts.push(say('night-marks.push-3'))
  return parts.length ? parts.join(say('night-marks.join')) : undefined
}
