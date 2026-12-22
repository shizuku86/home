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
import type {
  MonologueStore,
  Post,
  PostMark,
  StoredPost,
} from './monologue-types'
import { isPostId } from './parse-stored-post'
import { historyFull, photosListed, revised } from './post-history'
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
  history: (p.history ?? []).map((r) => ({
    text: r.text,
    photos: photoViews(id, r.photos),
    at: isoOf(r.at),
  })),
  marks: {
    ...(p.marks?.liked !== undefined && { liked: isoOf(p.marks.liked) }),
    ...(p.marks?.bookmarked !== undefined && {
      bookmarked: isoOf(p.marks.bookmarked),
    }),
  },
  createdAt: isoOf(p.createdAt),
  updatedAt: isoOf(p.updatedAt),
})

const say = textOf(monologueText)
const tooLong = () =>
  say('too-long', { max: maxPostLength.toLocaleString('ja-JP') })
const notFound = () => say('not-found')
const changed = () => say('changed')
const replyGone = () => say('reply-gone')
const noRoom = () => say('history-full')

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
    listed: photosListed,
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

  /** A post with what it is now kept in its history, before an edit. */
  const keeping = (revision: string) => (value: StoredPost) => {
    const next = revised(value, revision)
    if (historyFull(next)) throw new RecordRefused(noRoom())
    return next
  }

  /**
   * Rewrites a post's text, keeping what it was in its history, unless it
   * changed since `seen` was read (another screen wrote it); its photos
   * may have changed meanwhile.
   */
  async function edit(
    seen: Pick<Post, 'id' | 'text'>,
    input: { text: unknown; revision?: string },
  ): Promise<Post> {
    const text = postTextOf(input.text)
    if (text === undefined) throw new RecordRefused(tooLong())
    await entries.refresh()
    return entries.change(() => {
      const entry = find(seen.id)
      if (!entry) return refusedPlan(notFound())
      // Already so (written before with its answer lost): nothing to keep.
      if (entry.value.text === text)
        return { changes: [], result: () => postOf(seen.id, entry.value) }
      if (entry.value.text !== seen.text) return refusedPlan(changed())
      const next: StoredPost = {
        ...keeping(input.revision ?? newId())(entry.value),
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
        result: () => photosListed(entry.value),
      }
    })
    await photos.forget(gone)
  }

  /** The same for a step after an edit's first: kept already. */
  const keepingOnce = (revision: string) => (value: StoredPost) =>
    value.history?.at(-1)?.id === revision ? value : keeping(revision)(value)

  /**
   * Adds a photo to a post: as a step of the edit `revision`, or, without
   * it, of writing a new post (then there is nothing before to keep).
   */
  function addPhoto(
    id: string,
    image: Blob,
    revision?: string,
  ): Promise<PhotoView> {
    return photos.add(
      find,
      id,
      image,
      revision === undefined ? undefined : keepingOnce(revision),
    )
  }

  /**
   * Removes a photo from a post, as a step of the edit `revision`; its
   * history keeps it. One already gone counts as removed.
   */
  function removePhoto(
    id: string,
    photoId: string,
    revision = newId(),
  ): Promise<void> {
    return photos.remove(find, id, photoId, keepingOnce(revision))
  }

  /**
   * Puts a mark on a post, or takes it off; already so, nothing changes.
   * It is no edit: neither its history nor when it was updated moves.
   */
  async function mark(id: string, name: PostMark, on: boolean): Promise<void> {
    await entries.refresh()
    await entries.change(() => {
      const entry = find(id)
      if (!entry) return refusedPlan(notFound())
      const { [name]: marked, ...others } = entry.value.marks ?? {}
      if ((marked !== undefined) === on)
        return { changes: [], result: () => undefined }
      const next: StoredPost = {
        ...entry.value,
        marks: on ? { ...others, [name]: now() } : others,
      }
      return {
        changes: [entries.write(id, entry.version, next)],
        result: () => undefined,
      }
    })
  }

  return {
    list,
    post,
    edit,
    remove,
    addPhoto,
    removePhoto,
    mark,
    photoUrl: (url: string) => photos.url(url),
  }
}

export type SealedMonologue = ReturnType<typeof createSealedMonologue>
