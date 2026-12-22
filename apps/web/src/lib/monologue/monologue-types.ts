import type { PhotoView, StoredPhoto } from '../photos/photo-types'
import type { SealedStore } from '../sealed-records/sealed-store'

// The ひとりごと posts: short writings with photos, seen by their writer
// only (docs/monologue.md).

/** The kind of a post among the space's encrypted items. */
export const POST_KIND = 16

/** The longest post, in characters. */
export const maxPostLength = 2000

/** What a post was before an edit. */
export interface StoredRevision {
  /** The edit that replaced it: one edit's steps make one revision. */
  id: string
  text: string
  photos: StoredPhoto[]
  /** When it was written. */
  at: number
}

/** What is put on a post: いいね, or ブックマーク. */
export type PostMark = 'liked' | 'bookmarked'

export interface StoredPost {
  schema: 1
  text: string
  photos: StoredPhoto[]
  /** The post this one answers, as a thread of one's own; absent on a post of its own. */
  replyTo?: string
  /** What it was before each edit, the oldest first; absent until edited. */
  history?: StoredRevision[]
  /** When it was marked, for each mark on it. */
  marks?: Partial<Record<PostMark, number>>
  createdAt: number
  updatedAt: number
}

/** What a post was before an edit, as the page shows it. */
export interface PostRevision {
  text: string
  photos: PhotoView[]
  /** When it was written. */
  at: string
}

/** A post as the page shows it. */
export interface Post {
  id: string
  text: string
  photos: PhotoView[]
  /** The post this one answers (it may have been deleted since). */
  replyTo?: string
  /** What it was before each edit, the oldest first. */
  history: PostRevision[]
  /** When it was marked, for each mark on it. */
  marks: Partial<Record<PostMark, string>>
  createdAt: string
  updatedAt: string
}

export type MonologueStore = SealedStore<typeof POST_KIND>
