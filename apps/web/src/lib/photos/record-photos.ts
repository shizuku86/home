import { answer, fail, notFound } from '../sealed-records/record-response'
import { nextUpdated } from '../sealed-records/record-times'
import type {
  SealedEntries,
  SealedEntry,
} from '../sealed-records/sealed-entries'
import { photoAd } from './photo-cipher'
import type {
  PhotoCipher,
  SealedBlobs,
  StoredPhoto,
  WithPhotos,
} from './photo-types'
import { sealedPhotoUrl } from './photo-types'
import { sniffPhotoType } from '../../../../shared/photo-type'
import { maxPhotoBytes, photosPerRecord } from './photo-rules'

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
    },
  ) {}

  /** `POST /{id}/photos`: the image, encrypted and kept, then listed. */
  async add(
    find: (id: string) => SealedEntry<T, TKind> | undefined,
    id: string,
    image: Blob,
  ) {
    const { entries, deps } = this
    await entries.refresh()
    if (!find(id)) return notFound()
    if (image.size > maxPhotoBytes) return fail(413, 'Photo too large')
    const bytes = new Uint8Array(await image.arrayBuffer())
    const type = sniffPhotoType(bytes)
    if (!type) return fail(415, 'Not a JPEG, PNG or WebP image')
    if (find(id)!.value.photos.length >= photosPerRecord)
      return fail(409, 'Too many photos')
    const photoId = deps.newId()
    const sealed = deps.cipher.seal(bytes, photoAd(photoId, type))
    await deps.blobs.put(photoId, sealed.data)
    const photo: StoredPhoto = { id: photoId, key: sealed.key, type }
    this.opened.set(photoId, Promise.resolve(urlOf(bytes, type)))
    const result = await entries
      .change(() => {
        const entry = find(id)
        if (!entry) return { changes: [], result: notFound }
        if (entry.value.photos.length >= photosPerRecord)
          return { changes: [], result: () => fail(409, 'Too many photos') }
        return {
          changes: [
            rewritten(id, entry, {
              ...entry.value,
              photos: [...entry.value.photos, photo],
              updatedAt: nextUpdated(deps.now(), entry.value.updatedAt),
            }),
          ],
          result: () =>
            answer(201, { id: photoId, url: sealedPhotoUrl(id, photoId) }),
        }
      })
      .catch(async (cause: unknown) => {
        // The write may have gone through with its answer lost: a photo
        // its record lists is kept, and counts as added.
        await entries.ensureLoaded().catch(() => undefined)
        if (find(id)?.value.photos.some((p) => p.id === photoId))
          return answer(201, { id: photoId, url: sealedPhotoUrl(id, photoId) })
        await deps.blobs.remove(photoId).catch(() => undefined)
        throw cause
      })
    if (result.status !== 201)
      await deps.blobs.remove(photoId).catch(() => undefined)
    return result
  }

  /** `DELETE /{id}/photos/{photoId}`. */
  async remove(
    find: (id: string) => SealedEntry<T, TKind> | undefined,
    id: string,
    photoId: string,
  ) {
    const { entries, deps } = this
    await entries.refresh()
    const result = await entries.change(() => {
      const entry = find(id)
      if (!entry?.value.photos.some((p) => p.id === photoId))
        return { changes: [], result: notFound }
      return {
        changes: [
          rewritten(id, entry, {
            ...entry.value,
            photos: entry.value.photos.filter((p) => p.id !== photoId),
            updatedAt: nextUpdated(deps.now(), entry.value.updatedAt),
          }),
        ],
        result: () => answer(204),
      }
    })
    // The bytes last: listed nowhere now, they are only kept space.
    if (result.status === 204)
      await deps.blobs.remove(photoId).catch(() => undefined)
    return result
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

/** A record written over the version read. */
const rewritten = <T, TKind extends number>(
  id: string,
  entry: SealedEntry<T, TKind>,
  value: T,
) => ({ id, kind: entry.kind, expectedVersion: entry.version, value })
