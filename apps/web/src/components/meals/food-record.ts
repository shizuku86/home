import type { FoodKind } from '#/lib/food/food-kinds'

export type { FoodKind }

/** What the form sends for a meal or cooking record. */
export type FoodRecordInput = {
  content: string
  amount: number
  recordedOn: string
  recipe?: string
  timesEaten?: number
}

export interface FoodPhoto {
  id: string
  url: string
}

/** A record as the list and the form show it. */
export type FoodRecord = FoodRecordInput & {
  id: string
  costPerMeal?: number | null
  photos?: FoodPhoto[]
}

/**
 * Photos changed in the form, applied when the record is saved, one by
 * one: each says when it is done, so a second try sends only the rest.
 */
export interface PhotoChanges {
  added: { blob: Blob; onSent: (photo: FoodPhoto) => void }[]
  removed: { id: string; onGone: () => void }[]
}

export const yen = (value: number) =>
  `${value.toLocaleString('ja-JP', { maximumFractionDigits: 2 })}円`
