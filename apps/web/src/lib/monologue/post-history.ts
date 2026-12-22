import type { StoredPhoto } from '../photos/photo-types'
import type { StoredPost } from './monologue-types'

// What a post was before each edit, kept inside the post itself, so it is
// encrypted, read and deleted with it (docs/monologue.md).

/**
 * The most a post may take with its history, in bytes. The server takes
 * 1,000,000 characters of base64url for an item (750,000 bytes); this
 * leaves room for the encryption's own.
 */
export const maxPostBytes = 600_000

/**
 * The post with what it is now added to its history, before the edit
 * `revision` changes it.
 */
export function revised(post: StoredPost, revision: string): StoredPost {
  const history = post.history ?? []
  return {
    ...post,
    history: [
      ...history,
      {
        id: revision,
        text: post.text,
        photos: post.photos,
        // As first written, or as the last edit left it.
        at: history.length ? post.updatedAt : post.createdAt,
      },
    ],
  }
}

/** Whether a post is past what one item may hold. */
export const historyFull = (post: StoredPost) =>
  new TextEncoder().encode(JSON.stringify(post)).length > maxPostBytes

/** Every photo a post lists, now or in its history, each once. */
export function photosListed(post: StoredPost): StoredPhoto[] {
  const all = [post, ...(post.history ?? [])].flatMap((r) => r.photos)
  return [...new Map(all.map((photo) => [photo.id, photo])).values()]
}
