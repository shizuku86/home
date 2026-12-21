import { foodAddPhoto, foodRemovePhoto, foodRequest } from '#/lib/food'
import { savePhotoChanges } from '../photos/photo-changes'
import type { PhotoChanges } from '../photos/photo-changes'
import type { FoodKind, FoodRecord, FoodRecordInput } from './food-record'

/**
 * Saves a record, then its photos (a photo needs the record's id).
 * `onRecordSaved` hears of the record as soon as it is saved, so a second
 * try after a failed photo edits it rather than registering it again.
 */
export async function saveFoodRecord({
  kind,
  existing,
  input,
  photos,
  onRecordSaved,
}: {
  kind: FoodKind
  existing: FoodRecord | undefined
  input: FoodRecordInput
  photos: PhotoChanges
  onRecordSaved: (record: FoodRecord) => void
}) {
  const saved = await foodRequest<FoodRecord>(
    kind,
    existing ? `/${encodeURIComponent(existing.id)}` : '',
    {
      method: existing ? 'PATCH' : 'POST',
      body: JSON.stringify(input),
    },
  )
  onRecordSaved(saved)
  await savePhotoChanges(photos, {
    add: (blob) => foodAddPhoto(kind, saved.id, blob),
    remove: (photoId) => foodRemovePhoto(kind, saved.id, photoId),
  })
}
