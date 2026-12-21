import type { PhotoView } from '#/lib/photos/photo-types'
import { RecordRefused } from '#/lib/sealed-records/record-refused'

import { textOf } from '#/lib/text/text'
import photosText from '#/text/photos.gen'

const say = textOf(photosText)
/** Opens a `sealed-photo:` URL as one an <img> shows. */
export type OpenPhoto = (url: string) => Promise<string>

/**
 * Photos changed in a form, applied when the record is saved, one by one:
 * each says when it is done, so a second try sends only the rest.
 */
export interface PhotoChanges {
  added: { blob: Blob; onSent: (photo: PhotoView) => void }[]
  removed: { id: string; onGone: () => void }[]
}

/** The record was saved, but not all of its photo changes. */
export class PhotosUnsent extends RecordRefused {}

const unsentRecord = () => say('photo-changes.unsent-record')

/** Sends a saved record's photo changes (a photo needs the record's id). */
export async function savePhotoChanges(
  changes: PhotoChanges,
  send: {
    add: (blob: Blob) => Promise<PhotoView>
    remove: (photoId: string) => Promise<void>
  },
  /** What to say when not all were sent: what to press to send the rest. */
  unsent = unsentRecord(),
) {
  for (const item of changes.removed) {
    await send.remove(item.id).catch(() => {
      throw new PhotosUnsent(unsent)
    })
    item.onGone()
  }
  for (const item of changes.added) {
    const photo = await send.add(item.blob).catch(() => {
      throw new PhotosUnsent(unsent)
    })
    item.onSent(photo)
  }
}
