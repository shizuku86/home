// The ひとりごと posts in encrypted storage: one item per post, of kind
// `post`, in an audience only its writer reads (docs/monologue.md). Their
// photos are encrypted blobs, as the meals'.

import { RecordPhotos } from '../photos/record-photos'
import { photoViews } from '../photos/photo-types'
import type { PhotoCipher, PhotoView, SealedBlobs } from '../photos/photo-types'
import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { MonologueEntries } from './monologue-entries'
import { maxPostLength } from './monologue-types'
import type { MonologueStore, Post, StoredPost } from './monologue-types'
import { isPostId } from './parse-stored-post'
import { postTextOf } from './post-text'
import monologueText from '../../text/monologue.gen'
import { textOf } from '../text/text'

export interface SealedMonologueDeps {
  store: MonologueStore
  audienceId: string
  blobs: SealedBlobs
  cipher: PhotoCipher
  now?: () => number
  newId?: () => string
}

const postOf = (id: string, p: StoredPost): Post => ({
  id,
  text: p.text,
  photos: photoViews(id, p.photos),
  ...(p.replyTo !== undefined && { replyTo: p.replyTo }),
  createdAt: isoOf(p.createdAt),
  updatedAt: isoOf(p.updatedAt),
})

const say = textOf(monologueText)
const tooLong = () =>
  say('too-long', { max: maxPostLength.toLocaleString('ja-JP') })
const notFound = () => say('not-found')
const changed = () => say('changed')
const replyGone = () => say('reply-gone')

export function createSealedMonologue(deps: SealedMonologueDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new MonologueEntries(deps.store, deps.audienceId)
  const photos = new RecordPhotos(entries, {
    blobs: deps.blobs,
    cipher: deps.cipher,
    now,
    newId,
    notFound: notFound(),
  })
  const find = (id: string) => entries.get(id)

  /** Every post, the newest first. */
  async function list(): Promise<Post[]> {
    await entries.refresh()
    return entries.sorted().map(([id, e]) => postOf(id, e.value))
  }

  /**
   * Writes a new post (its photos are added after, to its id), or, with
   * `replyTo`, an answer to a post still there. Sent again with the same
   * `id` (its answer was lost), it is the post already written: nothing is
   * written twice.
   */
  async function post(input: {
    id?: string
    text: unknown
    replyTo?: unknown
  }): Promise<Post> {
    const text = postTextOf(input.text)
    if (text === undefined) throw new RecordRefused(tooLong())
    const { replyTo } = input
    if (replyTo !== undefined && !isPostId(replyTo))
      throw new RecordRefused(replyGone())
    const id = input.id ?? newId()
    await entries.refresh()
    return entries.change(() => {
      const written = find(id)
      if (written)
        return { changes: [], result: () => postOf(id, written.value) }
      if (replyTo !== undefined && !find(replyTo))
        return refusedPlan(replyGone())
      const at = now()
      const next: StoredPost = {
        schema: 1,
        text,
        photos: [],
        ...(replyTo !== undefined && { replyTo }),
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [entries.write(id, 0n, next)],
        result: () => postOf(id, next),
      }
    })
  }

  /**
   * Rewrites a post's text, unless its text changed since `seen` was read
   * (another screen wrote it); its photos may have changed meanwhile.
   */
  async function edit(
    seen: Pick<Post, 'id' | 'text'>,
    input: { text: unknown },
  ): Promise<Post> {
    const text = postTextOf(input.text)
    if (text === undefined) throw new RecordRefused(tooLong())
    await entries.refresh()
    return entries.change(() => {
      const entry = find(seen.id)
      if (!entry) return refusedPlan(notFound())
      if (entry.value.text !== seen.text) return refusedPlan(changed())
      const next: StoredPost = {
        ...entry.value,
        text,
        updatedAt: nextUpdated(now(), entry.value.updatedAt),
      }
      return {
        changes: [entries.write(seen.id, entry.version, next)],
        result: () => postOf(seen.id, next),
      }
    })
  }

  /**
   * Deletes a post, unless it changed since `seen` was read; then its
   * photos' bytes, listed nowhere now.
   */
  async function remove(seen: Post): Promise<void> {
    await entries.refresh()
    const gone = await entries.change(() => {
      const entry = find(seen.id)
      if (!entry) return refusedPlan(notFound())
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(changed())
      return {
        changes: [entries.write(seen.id, entry.version)],
        result: () => entry.value.photos,
      }
    })
    await photos.forget(gone)
  }

  /** Adds a photo to a post. */
  function addPhoto(id: string, image: Blob): Promise<PhotoView> {
    return photos.add(find, id, image)
  }

  /** Removes a photo from a post; one already gone counts as removed. */
  function removePhoto(id: string, photoId: string): Promise<void> {
    return photos.remove(find, id, photoId)
  }

  return {
    list,
    post,
    edit,
    remove,
    addPhoto,
    removePhoto,
    photoUrl: (url: string) => photos.url(url),
  }
}

export type SealedMonologue = ReturnType<typeof createSealedMonologue>
