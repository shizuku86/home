import type { SealedStore } from '../sealed-records/sealed-store'

/** The kind of the morning routine's steps in encrypted storage (one item). */
export const ROUTINE_KIND = 12
/** The kind of a morning's record of the steps done (one per day). */
export const ROUTINE_DAY_KIND = 13

/**
 * What a step is: おはよう and the weight are done when the sleep and
 * weight records say so; a video and a plain step when checked.
 */
export type RoutineStepKind = 'wake' | 'video' | 'weight' | 'check'

export interface RoutineStep {
  id: string
  kind: RoutineStepKind
  label: string
  /** The YouTube video a `video` step plays (its 11-character ID). */
  videoId?: string
}

/** A morning as stored (encrypted) in its item: version 1 of the format. */
export interface StoredRoutineDay {
  schema: 1
  /** The local date the sleep day began on, as `2026-12-18`. */
  day: string
  /** When each checked step was done (milliseconds), by step ID. */
  done: Record<string, number>
  createdAt: number
  updatedAt: number
}

/** A morning as the page shows it. */
export interface RoutineDay {
  id: string
  day: string
  /** When each checked step was done (ISO), by step ID. */
  done: Record<string, string>
}

/** The parts of the encrypted store the routine uses. */
export type RoutineStore = SealedStore<
  typeof ROUTINE_KIND | typeof ROUTINE_DAY_KIND
>
