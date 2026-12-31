import type { SealedStore } from '../sealed-records/sealed-store'

// Something timed from a press to another (a walk, reading): each kind of
// it has its own kind in encrypted storage, in the health records' space.

export const WALK_KIND = 20
export const READING_KIND = 21
export type SpanKind = typeof WALK_KIND | typeof READING_KIND

/** A span as stored (encrypted) in its item: version 1 of the format. */
export interface StoredSpan {
  schema: 1
  /** When it was begun, in ms. */
  startedAt: number
  /** When it was ended; null while it goes on, or when never said. */
  endedAt: number | null
  /**
   * The devices' hold (制御) made for it, by its `changedAt`: freed with
   * its end. Only reading makes one.
   */
  hold?: number
  createdAt: number
  /** Raised by every change, so a change made from an older view is told. */
  updatedAt: number
}

/** A span as the page shows it. */
export interface Span {
  id: string
  startedAt: number
  endedAt: number | null
  hold?: number
  updatedAt: number
}

export type SpanStore = SealedStore<SpanKind>
