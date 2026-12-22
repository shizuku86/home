import { parseStoredPhotos } from '../photos/parse-stored-photos'
import { MonologueTampered } from './monologue-errors'
import type { StoredPost, StoredRevision } from './monologue-types'
import { postTextOf } from './post-text'

/** A post's id, as ids are made here (a UUID, or a test's short one). */
export function isPostId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9A-Za-z_-]{1,64}$/.test(value)
}

/** A post's stored history, or undefined when it is not readable. */
function parseHistory(value: unknown): StoredRevision[] | undefined {
  if (!Array.isArray(value)) return undefined
  const history: StoredRevision[] = []
  for (const item of value as (Partial<StoredRevision> | null)[]) {
    const text = postTextOf(item?.text)
    const photos = parseStoredPhotos(item?.photos)
    if (
      !item ||
      !isPostId(item.id) ||
      text === undefined ||
      !photos ||
      typeof item.at !== 'number'
    )
      return undefined
    history.push({ id: item.id, text, photos, at: item.at })
  }
  return history
}

/** A post's stored marks, or undefined when they are not readable. */
function parseMarks(value: unknown): StoredPost['marks'] {
  if (typeof value !== 'object' || value === null) return undefined
  const { liked, bookmarked } = value as Record<string, unknown>
  const isTime = (at: unknown): at is number | undefined =>
    at === undefined || typeof at === 'number'
  if (!isTime(liked) || !isTime(bookmarked)) return undefined
  return {
    ...(liked !== undefined && { liked }),
    ...(bookmarked !== undefined && { bookmarked }),
  }
}

/** One stored post, refused when it is not one this page wrote. */
export function parseStoredPost(json: string): StoredPost {
  const value = JSON.parse(json) as Partial<StoredPost>
  const text = postTextOf(value.text)
  const photos = parseStoredPhotos(value.photos)
  const history =
    value.history === undefined ? undefined : parseHistory(value.history)
  const marks = value.marks === undefined ? undefined : parseMarks(value.marks)
  if (
    value.schema !== 1 ||
    text === undefined ||
    !photos ||
    (value.replyTo !== undefined && !isPostId(value.replyTo)) ||
    (value.history !== undefined && !history) ||
    (value.marks !== undefined && !marks) ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new MonologueTampered('a stored post is not readable')
  return {
    schema: 1,
    text,
    photos,
    ...(value.replyTo !== undefined && { replyTo: value.replyTo }),
    ...(history && { history }),
    ...(marks && { marks }),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
