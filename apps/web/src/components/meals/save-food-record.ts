import { foodAddPhoto, foodRemovePhoto, foodRequest } from '#/lib/food'
import type {
  FoodKind,
  FoodRecord,
  FoodRecordInput,
  PhotoChanges,
} from './food-record'

const unsent =
  '記録は保存しました。写真の一部を反映できませんでした。もう一度「保存」を押すと、残りを反映します。'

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
  for (const item of photos.removed) {
    await foodRemovePhoto(kind, saved.id, item.id).catch(() => {
      throw new Error(unsent)
    })
    item.onGone()
  }
  for (const item of photos.added) {
    const photo = await foodAddPhoto(kind, saved.id, item.blob).catch(() => {
      throw new Error(unsent)
    })
    item.onSent(photo)
  }
}
