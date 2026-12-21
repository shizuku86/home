import type { RecordResponse } from '../sealed-records/record-response'
import type { SealedStore } from '../sealed-records/sealed-store'
import type { FoodKindCode } from './food-kinds'
import type { PhotoView, StoredPhoto } from '../photos/photo-types'

export interface StoredFood {
  schema: 1
  content: string
  amount: number
  recordedOn: string
  recipe?: string
  timesEaten?: number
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
}

export type FoodStore = SealedStore<FoodKindCode>



export type FoodResponse = RecordResponse
