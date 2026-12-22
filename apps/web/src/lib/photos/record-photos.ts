import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { nextUpdated } from '../sealed-records/record-times'
import type {
  SealedEntries,
  SealedEntry,
} from '../sealed-records/sealed-entries'
import { photoAd } from './photo-cipher'
import type {
  PhotoCipher,
  PhotoView,
  SealedBlobs,
  StoredPhoto,
  WithPhotos,
} from './photo-types'
import { sealedPhotoUrl } from './photo-types'
import { sniffPhotoType } from '../../../../shared/photo-type'
import { maxPhotoBytes, photosPerRecord } from './photo-rules'

import { textOf } from '../text/text'
import photosText from '../../text/photos.gen'

const say = textOf(photosText)
const urlOf = (bytes: Uint8Array, type: string) =>
  URL.createObjectURL(new Blob([bytes.slice().buffer], { type }))

/**
 * The photos of encrypted records (meals, ひとりごと): encrypted blobs, each
 * under a key of its own kept in its record, and opened in this tab as
 * object URLs. `find` names the record a request may change (a page may
 * reach only its own kind).
 */
export class RecordPhotos<T extends WithPhotos, TKind extends number> {
  /** Photos opened in this tab, by blob id. */
  private readonly opened = new Map<string, Promise<string>>()

  constructor(
    private readonly entries: SealedEntries<T, TKind>,
    private readonly deps: {
      blobs: SealedBlobs
      cipher: PhotoCipher
      now: () => number
      newId: () => string
      /** Said when the record a photo is for is gone. */
      notFound: string
      /**
       * Every photo a record still lists, when it keeps more than those
       * it shows (a post's history): their bytes stay.
       */
      listed?: (value: T) => StoredPhoto[]
    },
  ) {}

  private listed(value: T) {
    return this.deps.listed?.(value) ?? value.photos
  }

  /**
   * Adds an image to a record, encrypted and kept, then listed. `before`
   * is done to the record in the same write (a post keeps its history).
   */
  async add(
    find: (id: string) => SealedEntry<T, TKind> | undefined,
    id: string,
    image: Blob,
    before: (value: T) => T = (value) => value,
  ): Promise<PhotoView> {
    const { entries, deps } = this
    await entries.refresh()
    if (!find(id)) throw new RecordRefused(deps.notFound)
    if (image.size > maxPhotoBytes) throw new RecordRefused(unusable())
    const bytes = new Uint8Array(await image.arrayBuffer())
    const type = sniffPhotoType(bytes)
    if (!type) throw new RecordRefused(unusable())
    if (find(id)!.value.photos.length >= photosPerRecord)
      throw new RecordRefused(tooMany())
    const photoId = deps.newId()
    const sealed = deps.cipher.seal(bytes, photoAd(photoId, type))
    await deps.blobs.put(photoId, sealed.data)
    const photo: StoredPhoto = { id: photoId, key: sealed.key, type }
    this.opened.set(photoId, Promise.resolve(urlOf(bytes, type)))
    const view = { id: photoId, url: sealedPhotoUrl(id, photoId) }
    return entries
      .change(() => {
        const entry = find(id)
        if (!entry) return refusedPlan(deps.notFound)
        if (entry.value.photos.length >= photosPerRecord)
          return refusedPlan(tooMany())
        return {
          changes: [
            rewritten(id, entry, {
              ...before(entry.value),
              photos: [...entry.value.photos, photo],
              updatedAt: nextUpdated(deps.now(), entry.value.updatedAt),
            }),
          ],
          result: () => view,
        }
      })
      .catch(async (cause: unknown) => {
        // The write may have gone through with its answer lost: a photo
        // its record lists is kept, and counts as added.
        if (!(cause instanceof RecordRefused)) {
          await entries.ensureLoaded().catch(() => undefined)
          if (find(id)?.value.photos.some((p) => p.id === photoId)) return view
        }
        await deps.blobs.remove(photoId).catch(() => undefined)
        throw cause
      })
  }

  /**
   * Removes a photo from a record; one already gone counts as removed.
   * `before` is as in `add`.
   */
  async remove(
    find: (id: string) => SealedEntry<T, TKind> | undefined,
    id: string,
    photoId: string,
    before: (value: T) => T = (value) => value,
  ): Promise<void> {
    const { entries, deps } = this
    await entries.refresh()
    const removed = await entries.change(() => {
      const entry = find(id)
      if (!entry?.value.photos.some((p) => p.id === photoId))
        return { changes: [], result: () => false }
      const next: T = {
        ...before(entry.value),
        photos: entry.value.photos.filter((p) => p.id !== photoId),
        updatedAt: nextUpdated(deps.now(), entry.value.updatedAt),
      }
      return {
        changes: [rewritten(id, entry, next)],
        result: () => !this.listed(next).some((p) => p.id === photoId),
      }
    })
    // The bytes last: listed nowhere now, they are only kept space.
    if (removed) await deps.blobs.remove(photoId).catch(() => undefined)
  }

  /** Drops the bytes of photos no record lists any more. */
  async forget(photos: StoredPhoto[]) {
    for (const photo of photos) {
      this.opened.delete(photo.id)
      await this.deps.blobs.remove(photo.id).catch(() => undefined)
    }
  }

  /** A `sealed-photo:` URL, as one an <img> shows. */
  async url(url: string) {
    const match = /^sealed-photo:([^/]+)\/([^/]+)$/.exec(url)
    if (!match) throw new Error('Not a sealed photo')
    const [, recordId, photoId] = match
    const kept = this.opened.get(photoId)
    if (kept) return kept
    await this.entries.ensureLoaded()
    const record = this.entries.get(recordId)
    const photo =
      record && this.listed(record.value).find((p) => p.id === photoId)
    if (!photo) throw new Error('Not found')
    const pending = this.deps.blobs.get(photoId).then((data) => {
      const bytes = this.deps.cipher.open(
        photo.key,
        data,
        photoAd(photo.id, photo.type),
      )
      return urlOf(bytes, photo.type)
    })
    this.opened.set(photoId, pending)
    pending.catch(() => this.opened.delete(photoId))
    return pending
  }
}

const unusable = () => say('record-photos.unusable')
const tooMany = () => say('record-photos.too-many', { photosPerRecord })

/** A record written over the version read. */
const rewritten = <T, TKind extends number>(
  id: string,
  entry: SealedEntry<T, TKind>,
  value: T,
) => ({ id, kind: entry.kind, expectedVersion: entry.version, value })
