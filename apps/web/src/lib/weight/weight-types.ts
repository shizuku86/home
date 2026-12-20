import type { SealedStore } from '../sealed-records/sealed-store'

/** The kind of a weight record in encrypted storage (one per day). */
export const WEIGHT_KIND = 11

/** A record as stored (encrypted) in its item: version 1 of the format. */
export interface StoredWeight {
  schema: 1
  /** The local day it was weighed, as `2026-12-18`. */
  day: string
  /** Kilograms, to two decimal places (one before 2026-12-20). */
  kg: number
  createdAt: number
  /** Raised by every change, so a change made from an older view is told. */
  updatedAt: number
}

/** A record as the page shows it. */
export interface WeightRecord {
  id: string
  day: string
  kg: number
  updatedAt: string
}

/** The parts of the encrypted store the weight records use. */
export type WeightStore = SealedStore<typeof WEIGHT_KIND>
