import type { SealedStore } from '../sealed-records/sealed-store'
import type { FoodKindCode } from './food-kinds'
import type { PhotoView, StoredPhoto } from '../photos/photo-types'
import type { MealKind } from './meal-kinds'
import type { FOOD_ITEM_KIND, MealItem } from './food-items'

/** A piece of gum, chewed from `startedAt` until `endedAt` (ms), if said. */
export interface GumPiece {
  startedAt: number
  endedAt?: number
}

/**
 * The pieces chewed one after another, the first one first. A record made
 * before they were put together has none: it is one piece, from when it was
 * recorded until its own `endedAt` (`piecesOf`, lib/gum/gum.ts).
 */
export interface GumTime {
  pieces?: GumPiece[]
  endedAt?: number
}

export interface StoredFood {
  schema: 1
  content: string
  amount: number
  recordedOn: string
  recipe?: string
  timesEaten?: number
  /** Which meal of the day it was; a cooking has none. */
  mealKind?: MealKind
  /** A meal's いつもの foods; with them, `content` may be empty. */
  items?: MealItem[]
  /** Only gum has it (lib/gum/gum.ts). */
  gum?: GumTime
  photos: StoredPhoto[]
  createdAt: number
  updatedAt: number
}

export interface FoodView {
  id: string
  photos: PhotoView[]
  content: string
  amount: number
  recordedOn: string
  createdAt: string
  updatedAt: string
  recipe?: string
  timesEaten?: number
  costPerMeal?: number | null
  mealKind?: MealKind
  items?: MealItem[]
  gum?: GumTime
}

export type FoodStore = SealedStore<FoodKindCode | typeof FOOD_ITEM_KIND>
