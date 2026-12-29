import type { SealedStore } from '../sealed-records/sealed-store'

/** The kind of a walk in encrypted storage (the health records' space). */
export const WALK_KIND = 20

/** A walk as stored (encrypted) in its item: version 1 of the format. */
export interface StoredWalk {
  schema: 1
  /** When it was set out on, in ms. */
  startedAt: number
  /** When it was come back from; null while out, or when never said. */
  endedAt: number | null
  createdAt: number
  /** Raised by every change, so a change made from an older view is told. */
  updatedAt: number
}

/** A walk as the page shows it. */
export interface Walk {
  id: string
  startedAt: number
  endedAt: number | null
  updatedAt: number
}

export type WalkStore = SealedStore<typeof WALK_KIND>
