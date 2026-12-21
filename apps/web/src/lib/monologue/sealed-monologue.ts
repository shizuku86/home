// The ひとりごと posts in encrypted storage: one item per post, of kind
// `post`, in an audience only its writer reads (docs/monologue.md). Their
// photos are encrypted blobs, as the meals'.

import { photosPerRecord } from '../photos/photo-rules'
import { RecordPhotos } from '../photos/record-photos'
import { photoViews } from '../photos/photo-types'
import type { PhotoCipher, PhotoView, SealedBlobs } from '../photos/photo-types'
import type { RecordResponse } from '../sealed-records/record-response'
import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { MonologueRefused } from './monologue-errors'
import { MonologueEntries } from './monologue-entries'
import { maxPostLength } from './monologue-types'
import type { MonologueStore, Post, StoredPost } from './monologue-types'
import { postTextOf } from './post-text'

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
  createdAt: isoOf(p.createdAt),
  updatedAt: isoOf(p.updatedAt),
})

const tooLong = `${maxPostLength.toLocaleString('ja-JP')}文字までで書いてください。`
const notFound = '投稿が見つかりません。一覧を更新してください。'
const changed = '別の画面で投稿が変わりました。一覧を更新してください。'

/** A refusal the page shows, from a photo's answer. */
function photoRefusal(result: RecordResponse) {
  return new MonologueRefused(
    result.status === 404
      ? notFound
      : result.status === 409
        ? `写真は1件に${photosPerRecord}枚までです。`
        : result.status === 413 || result.status === 415
          ? 'この写真は使えません。'
          : '写真を保存できませんでした。もう一度お試しください。',
  )
}

const refuse = (message: string) => ({
  changes: [],
  result: (): never => {
    throw new MonologueRefused(message)
  },
})

export function createSealedMonologue(deps: SealedMonologueDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new MonologueEntries(deps.store, deps.audienceId)
  const photos = new RecordPhotos(entries, {
    blobs: deps.blobs,
    cipher: deps.cipher,
    now,
    newId,
  })
  const find = (id: string) => entries.get(id)

  /** Every post, the newest first. */
  async function list(): Promise<Post[]> {
    await entries.refresh()
    return entries.sorted().map(([id, e]) => postOf(id, e.value))
  }

  /**
   * Writes a new post (its photos are added after, to its id). Sent again
   * with the same `id` (its answer was lost), it is the post already
   * written: nothing is written twice.
   */
  async function post(input: { id?: string; text: unknown }): Promise<Post> {
    const text = postTextOf(input.text)
    if (text === undefined) throw new MonologueRefused(tooLong)
    const id = input.id ?? newId()
    await entries.refresh()
    return entries.change(() => {
      const written = find(id)
      if (written)
        return { changes: [], result: () => postOf(id, written.value) }
      const at = now()
      const next: StoredPost = {
        schema: 1,
        text,
        photos: [],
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
    if (text === undefined) throw new MonologueRefused(tooLong)
    await entries.refresh()
    return entries.change(() => {
      const entry = find(seen.id)
      if (!entry) return refuse(notFound)
      if (entry.value.text !== seen.text) return refuse(changed)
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
      if (!entry) return refuse(notFound)
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refuse(changed)
      return {
        changes: [entries.write(seen.id, entry.version)],
        result: () => entry.value.photos,
      }
    })
    await photos.forget(gone)
  }

  /** Adds a photo to a post. */
  async function addPhoto(id: string, image: Blob): Promise<PhotoView> {
    const result = await photos.add(find, id, image)
    if (result.status !== 201) throw photoRefusal(result)
    return result.json as PhotoView
  }

  /** Removes a photo from a post; one already gone counts as removed. */
  async function removePhoto(id: string, photoId: string): Promise<void> {
    const result = await photos.remove(find, id, photoId)
    if (result.status !== 204 && result.status !== 404)
      throw photoRefusal(result)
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
