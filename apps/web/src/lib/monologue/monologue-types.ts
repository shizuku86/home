import type { PhotoView, StoredPhoto } from '../photos/photo-types'
import type { SealedStore } from '../sealed-records/sealed-store'

// The ひとりごと posts: short writings with photos, seen by their writer
// only (docs/monologue.md).

/** The kind of a post among the space's encrypted items. */
export const POST_KIND = 16

/** The longest post, in characters. */
export const maxPostLength = 2000

export interface StoredPost {
  schema: 1
  text: string
  photos: StoredPhoto[]
  createdAt: number
  updatedAt: number
}

/** A post as the page shows it. */
export interface Post {
  id: string
  text: string
  photos: PhotoView[]
  createdAt: string
  updatedAt: string
}

export type MonologueStore = SealedStore<typeof POST_KIND>
