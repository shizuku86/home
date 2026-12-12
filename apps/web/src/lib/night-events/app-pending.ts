import { recordedNightEventOf } from './night-event'
import type { RecordedNightEvent } from './night-event'

/** What the Windows app hands over at a look (`pending_events`). */
export interface AppPending {
  /** The events to write; any not in the app's shape are left out. */
  events: RecordedNightEvent[]
  /** The ids to say the records have or not. */
  checked: string[]
}

/** The most ids the app checks at once. */
const MOST_CHECKED = 500

/** The app's answer, if it is one. */
export function appPendingOf(value: unknown): AppPending | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { events, checked } = value as Record<string, unknown>
  if (!Array.isArray(events) || !Array.isArray(checked)) return undefined
  if (checked.length > MOST_CHECKED) return undefined
  if (!checked.every((id) => typeof id === 'string')) return undefined
  return {
    events: events.flatMap((e) => recordedNightEventOf(e) ?? []),
    checked,
  }
}
