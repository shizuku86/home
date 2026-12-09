import { answer, fail, notFound } from '../sealed-records/record-response'
import { nextUpdated } from '../sealed-records/record-times'
import { rewrite } from './food-entries'
import type { FoodEntries } from './food-entries'
import type { FoodKind } from './food-kinds'
import type {
  FoodBlobs,
  PhotoCipher,
  StoredFood,
  StoredPhoto,
} from './food-types'
import { photoAd } from './photo-cipher'
import { sniffPhotoType } from '../../../../shared/photo-type'
import { maxPhotoBytes, photosPerRecord } from './photo-rules'

const urlOf = (bytes: Uint8Array, type: string) =>
  URL.createObjectURL(new Blob([bytes.slice().buffer], { type }))

/**
 * A record's photos: encrypted blobs, each under a key of its own kept in
 * the record, and opened in this tab as object URLs.
 */
export class FoodPhotos {
  /** Photos opened in this tab, by blob id. */
  private readonly opened = new Map<string, Promise<string>>()

  constructor(
    private readonly entries: FoodEntries,
    private readonly deps: {
      blobs: FoodBlobs
      cipher: PhotoCipher
      now: () => number
      newId: () => string
    },
  ) {}

  /** `POST /{id}/photos`: the image, encrypted and kept, then listed. */
  async add(kind: FoodKind, id: string, image: Blob) {
    const { entries, deps } = this
    await entries.refresh()
    if (!entries.ofKind(kind, id)) return notFound()
    if (image.size > maxPhotoBytes) return fail(413, 'Photo too large')
    const bytes = new Uint8Array(await image.arrayBuffer())
    const type = sniffPhotoType(bytes)
    if (!type) return fail(415, 'Not a JPEG, PNG or WebP image')
    if (entries.ofKind(kind, id)!.value.photos.length >= photosPerRecord)
      return fail(409, 'Too many photos')
    const photoId = deps.newId()
    const sealed = deps.cipher.seal(bytes, photoAd(photoId, type))
    await deps.blobs.put(photoId, sealed.data)
    const photo: StoredPhoto = { id: photoId, key: sealed.key, type }
    this.opened.set(photoId, Promise.resolve(urlOf(bytes, type)))
    const result = await entries
      .change(() => {
        const entry = entries.ofKind(kind, id)
        if (!entry) return { changes: [], result: notFound }
        if (entry.value.photos.length >= photosPerRecord)
          return { changes: [], result: () => fail(409, 'Too many photos') }
        const record: StoredFood = {
          ...entry.value,
          photos: [...entry.value.photos, photo],
          updatedAt: nextUpdated(deps.now(), entry.value.updatedAt),
        }
        return {
          changes: [rewrite(id, entry, record)],
          result: () =>
            answer(201, { id: photoId, url: `sealed-photo:${id}/${photoId}` }),
        }
      })
      .catch(async (cause: unknown) => {
        await deps.blobs.remove(photoId).catch(() => undefined)
        throw cause
      })
    if (result.status !== 201)
      await deps.blobs.remove(photoId).catch(() => undefined)
    return result
  }

  /** `DELETE /{id}/photos/{photoId}`. */
  async remove(kind: FoodKind, id: string, photoId: string) {
    const { entries, deps } = this
    await entries.refresh()
    const result = await entries.change(() => {
      const entry = entries.ofKind(kind, id)
      if (!entry?.value.photos.some((p) => p.id === photoId))
        return { changes: [], result: notFound }
      const record: StoredFood = {
        ...entry.value,
        photos: entry.value.photos.filter((p) => p.id !== photoId),
        updatedAt: nextUpdated(deps.now(), entry.value.updatedAt),
      }
      return {
        changes: [rewrite(id, entry, record)],
        result: () => answer(204),
      }
    })
    // The bytes last: listed nowhere now, they are only kept space.
    if (result.status === 204)
      await deps.blobs.remove(photoId).catch(() => undefined)
    return result
  }

  /** A `sealed-photo:` URL, as one an <img> shows. */
  async url(url: string) {
    const match = /^sealed-photo:([^/]+)\/([^/]+)$/.exec(url)
    if (!match) throw new Error('Not a sealed photo')
    const [, recordId, photoId] = match
    const kept = this.opened.get(photoId)
    if (kept) return kept
    await this.entries.ensureLoaded()
    const photo = this.entries
      .get(recordId)
      ?.value.photos.find((p) => p.id === photoId)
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
