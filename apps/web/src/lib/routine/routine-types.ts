import type { DayChecks } from '../day-checks/day-checks-types'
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
  /**
   * On the covering screens of the morning (morning-screens.ts): shown on
   * the same screen as the step before it.
   */
  together?: boolean
  /** The least seconds its screen takes, when it is the screen's first. */
  seconds?: number
}

/** The routine as kept: its steps, and since when the mornings are covered. */
export interface RoutinePlan {
  steps: RoutineStep[]
  /**
   * The first day (`2026-12-29`) whose morning and evening cover the phone
   * until they are done; undefined: every day.
   */
  coverFrom?: string
  /** Written only: `PRESET` (morning-preset.ts) when they were kept. */
  preset?: number
}

/**
 * A morning as the page shows it: `day` is the local date the sleep day
 * began on, `done` the checked steps by step ID.
 */
export type RoutineDay = DayChecks

/** The parts of the encrypted store the routine uses. */
export type RoutineStore = SealedStore<
  typeof ROUTINE_KIND | typeof ROUTINE_DAY_KIND
>
