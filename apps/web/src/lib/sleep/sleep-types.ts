import type { SealedNightEvents } from '../night-events/sealed-night-events'
import type { SealedNightSettings } from '../night-settings/sealed-night-settings'
import type { SealedSleep } from '../sealed-sleep'
import type {
  SealedSleepSettings,
  SleepSettingsValue,
} from '../sealed-sleep-settings'
import type { SealedCleaning } from '../cleaning/sealed-cleaning'
import type { SealedRoutine } from '../routine/sealed-routine'
import type { SealedSpans } from '../span/sealed-spans'
import type { SealedWeights } from '../weight/sealed-weights'

// Sleep records, the one-press おはよう／おやすみ, and the sleep day that
// starts at a chosen hour (05:00 by default) instead of midnight.

export interface SleepInput {
  sleptAt: string | null
  wokeAt: string | null
  /** A nap, not the night's sleep. Left out, it is not one. */
  nap?: boolean
}
export interface SleepRecord extends SleepInput {
  id: string
  /** Sent back with a change, so one made elsewhere is not overwritten. */
  updatedAt?: string
}
export type SleepSettings = SleepSettingsValue

/** The sleep records and their settings, open in this tab. */
export interface SleepEngine {
  /** The sleep records. */
  sleeps: SealedSleep
  /** The sleep settings, kept encrypted too. */
  settings: SealedSleepSettings
  /** Writes the Windows app's night events; which checked ids are held. */
  nightEvents: SealedNightEvents['record']
  /** The marks of the night's events recorded. */
  nightMarks: SealedNightEvents['marks']
  /** The night restriction's settings, for the Windows app. */
  nightSettings: SealedNightSettings
  /** The weight of each day, in the same space. */
  weights: SealedWeights
  /** The walks, in the same space. */
  walks: SealedSpans
  /** 読書, in the same space. */
  readings: SealedSpans
  /** The morning routine's steps and mornings, in the same space. */
  routine: SealedRoutine
  /** The cleaning's chores and days, in the same space. */
  cleaning: SealedCleaning
}

/** What one press did, so it can be taken back. */
export type Pressed =
  | { kind: 'created'; record: SleepRecord }
  | { kind: 'completed'; record: SleepRecord }
