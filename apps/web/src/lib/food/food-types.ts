import type { RecordResponse } from '../sealed-records/record-response'
import type { SealedStore } from '../sealed-records/sealed-store'
import type { FoodKindCode } from './food-kinds'

export interface StoredPhoto {
  /** The blob's id (`/api/v1/blobs/{id}`). */
  id: string
  /** The blob's key, base64. */
  key: string
  type: string
}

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

export interface FoodPhotoView {
  id: string
  /** `sealed-photo:<record>/<photo>`: opened by `photoUrl`. */
  url: string
}

export interface FoodView {
  id: string
  photos: FoodPhotoView[]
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

/** The encrypted photos on the server (`/api/v1/blobs`). */
export interface FoodBlobs {
  put: (id: string, bytes: Uint8Array) => Promise<void>
  get: (id: string) => Promise<Uint8Array>
  remove: (id: string) => Promise<void>
}

/** Encrypts one photo under a key of its own. */
export interface PhotoCipher {
  seal: (bytes: Uint8Array, ad: string) => { key: string; data: Uint8Array }
  open: (key: string, data: Uint8Array, ad: string) => Uint8Array
}

export type FoodResponse = RecordResponse
