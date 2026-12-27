import type { SealedStore } from '../sealed-records/sealed-store'
import type { FoodKindCode } from './food-kinds'
import type { PhotoView, StoredPhoto } from '../photos/photo-types'
import type { FOOD_ITEM_KIND, MealItem } from './food-items'

export interface StoredFood {
  schema: 1
  content: string
  amount: number
  recordedOn: string
  recipe?: string
  timesEaten?: number
  /** A meal's いつもの foods; with them, `content` may be empty. */
  items?: MealItem[]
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
  items?: MealItem[]
}

export type FoodStore = SealedStore<FoodKindCode | typeof FOOD_ITEM_KIND>
