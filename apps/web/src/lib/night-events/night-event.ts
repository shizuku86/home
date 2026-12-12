// The night's events the Windows app keeps (docs/windows-app-design.md 7):
// what the restriction did, and what the app's service found. Times are
// the PC's local time, as the app writes them.

export const NIGHT_EVENT_KIND = 9

/** A local time, `2026-12-13T01:00:00` (a fraction of a second may follow). */
type LocalTime = string

export type NightEvent =
  | { kind: 'slept'; at: LocalTime; by: 'button' | 'schedule' }
  | { kind: 'woke'; at: LocalTime }
  | {
      kind: 'unlockAsked'
      at: LocalTime
      readyAt: LocalTime
      until: LocalTime
      reason: string | null
    }
  | { kind: 'unlockCancelled'; at: LocalTime }
  | { kind: 'unlocked'; at: LocalTime; until: LocalTime }
  | { kind: 'relocked'; at: LocalTime }
  | { kind: 'appEnded'; at: LocalTime }
  | { kind: 'serviceStopped'; at: LocalTime }
  | { kind: 'serviceGap'; from: LocalTime; to: LocalTime }
  | { kind: 'clockChanged'; from: LocalTime; to: LocalTime }

/** An event with its id, which is also its record's. */
export interface RecordedNightEvent {
  id: string
  event: NightEvent
}

const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?$/
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** The longest reason the app takes, in UTF-8 bytes. */
const LONGEST_REASON = 2000

/** The times each kind has, beside `kind`. */
const timesOf: Record<NightEvent['kind'], readonly string[]> = {
  slept: ['at'],
  woke: ['at'],
  unlockAsked: ['at', 'readyAt', 'until'],
  unlockCancelled: ['at'],
  unlocked: ['at', 'until'],
  relocked: ['at'],
  appEnded: ['at'],
  serviceStopped: ['at'],
  serviceGap: ['from', 'to'],
  clockChanged: ['from', 'to'],
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The event, if `value` is one in the app's shape (nothing more). */
export function nightEventOf(value: unknown): NightEvent | undefined {
  if (!isObject(value) || typeof value.kind !== 'string') return undefined
  const times = Object.hasOwn(timesOf, value.kind)
    ? timesOf[value.kind as NightEvent['kind']]
    : undefined
  if (!times) return undefined
  const event: Record<string, unknown> = { kind: value.kind }
  for (const name of times) {
    const time = value[name]
    if (typeof time !== 'string' || !localTime.test(time)) return undefined
    event[name] = time
  }
  if (value.kind === 'slept') {
    if (value.by !== 'button' && value.by !== 'schedule') return undefined
    event.by = value.by
  }
  if (value.kind === 'unlockAsked') {
    const reason = value.reason ?? null
    if (
      reason !== null &&
      (typeof reason !== 'string' ||
        new TextEncoder().encode(reason).length > LONGEST_REASON)
    )
      return undefined
    event.reason = reason
  }
  return event as NightEvent
}

/** The recorded event, if `value` is one with a UUID id. */
export function recordedNightEventOf(
  value: unknown,
): RecordedNightEvent | undefined {
  if (!isObject(value) || typeof value.id !== 'string') return undefined
  if (!uuid.test(value.id)) return undefined
  const event = nightEventOf(value.event)
  return event && { id: value.id, event }
}
