import type { SealedStore } from '../sealed-records/sealed-store'
import type { FoodKindCode } from './food-kinds'
import type { PhotoView, StoredPhoto } from '../photos/photo-types'
import type { MealKind } from './meal-kinds'
import type { FOOD_ITEM_KIND, MealItem } from './food-items'

/** A gum was chewed from when it was recorded until `endedAt` (ms), if said. */
export interface GumTime {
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
  /** Only a piece of gum has it (lib/gum/gum.ts). */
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
