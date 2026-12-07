import { SpaceRoute } from './sealed-space/space-route'
import type { FoodKind } from './food/food-kinds'
import type { SealedFood } from './sealed-food'
import { answered, unavailable } from './sealed-space/answered'

// The meal and cooking records, encrypted and answered in this tab.
// Opened by the SealedFoodProvider; the meals page sends everything
// through here.

export const foodRoute = new SpaceRoute<SealedFood>({
  locked: 'パスワードを入力すると、食事・自炊の記録を表示できます。',
  notOpened: '記録を開けませんでした。ページを再読み込みしてください。',
})

export function foodFailure(status: number) {
  return new Error(
    status === 400
      ? '入力内容を確認してください。'
      : status === 404
        ? '記録が見つかりません。一覧を更新してください。'
        : status === unavailable.status
          ? '通信に失敗しました。もう一度お試しください。'
          : '保存に失敗しました。もう一度お試しください。',
  )
}

/** One request of the meal or cooking records. */
export async function foodRequest<T>(
  kind: FoodKind,
  path: string,
  options?: { method?: string; body?: string; signal?: AbortSignal },
): Promise<T> {
  const food = await foodRoute.open()
  const result = await answered(() =>
    food.request(
      kind,
      options?.method ?? 'GET',
      path,
      options?.body === undefined ? undefined : JSON.parse(options.body),
    ),
  )
  options?.signal?.throwIfAborted()
  if (result.status >= 300) throw foodFailure(result.status)
  return result.json as T
}

/** Adds a photo to a record; throws when it was not added. */
export async function foodAddPhoto(
  kind: FoodKind,
  id: string,
  blob: Blob,
): Promise<{ id: string; url: string }> {
  const food = await foodRoute.open()
  const result = await food.addPhoto(kind, id, blob)
  if (result.status !== 201) throw foodFailure(result.status)
  return result.json as { id: string; url: string }
}

/** Removes a photo; one already gone counts as removed. */
export async function foodRemovePhoto(
  kind: FoodKind,
  id: string,
  photoId: string,
) {
  const food = await foodRoute.open()
  const result = await food.removePhoto(kind, id, photoId)
  if (result.status !== 204 && result.status !== 404)
    throw foodFailure(result.status)
}

/** The URL an <img> shows for a photo, opened here. */
export async function foodPhotoUrl(url: string) {
  return (await foodRoute.open()).photoUrl(url)
}
