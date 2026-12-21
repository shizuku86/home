import { foodRoute } from '#/lib/food'
import { spaceCall } from '#/lib/sealed-space/space-call'
import { savePhotoChanges } from '../photos/photo-changes'
import type { PhotoChanges } from '../photos/photo-changes'
import type { FoodKind, FoodRecord, FoodRecordInput } from './food-record'

/**
 * Saves a record, then its photos (a photo needs the record's id).
 * `onRecordSaved` hears of the record as soon as it is saved, so a second
 * try after a failed photo edits it rather than registering it again.
 */
export function saveFoodRecord({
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
  return spaceCall(foodRoute, async (food) => {
    const saved = existing
      ? await food.update(kind, existing.id, input)
      : await food.create(kind, input)
    onRecordSaved(saved)
    await savePhotoChanges(photos, {
      add: (blob) => food.addPhoto(kind, saved.id, blob),
      remove: (photoId) => food.removePhoto(kind, saved.id, photoId),
    })
  })
}
