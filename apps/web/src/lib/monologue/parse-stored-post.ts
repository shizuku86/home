import { parseStoredPhotos } from '../photos/parse-stored-photos'
import { MonologueTampered } from './monologue-errors'
import type { StoredPost } from './monologue-types'
import { postTextOf } from './post-text'

/** One stored post, refused when it is not one this page wrote. */
export function parseStoredPost(json: string): StoredPost {
  const value = JSON.parse(json) as Partial<StoredPost>
  const text = postTextOf(value.text)
  const photos = parseStoredPhotos(value.photos)
  if (
    value.schema !== 1 ||
    text === undefined ||
    !photos ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new MonologueTampered('a stored post is not readable')
  return {
    schema: 1,
    text,
    photos,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
