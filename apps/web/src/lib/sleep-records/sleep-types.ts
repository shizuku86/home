import type { RecordResponse } from '../sealed-records/record-response'
import type { SealedStore } from '../sealed-records/sealed-store'

export const SLEEP_KIND = 6

/** A record as stored (encrypted) in its item: version 1 of the format. */
export interface StoredSleep {
  schema: 1
  sleptAt: string | null
  wokeAt: string | null
  /** A nap, not the night's sleep: kept only when true. */
  nap?: true
  createdAt: number
  /** Raised by every change, so a change made from an older view is told. */
  updatedAt: number
}

export interface SleepView {
  id: string
  sleptAt: string | null
  wokeAt: string | null
  nap: boolean
  createdAt: string
  updatedAt: string
}

/** The parts of the encrypted store the sleep records use. */
export type SleepStore = SealedStore<typeof SLEEP_KIND>

export type SleepResponse = RecordResponse
