import { SpaceRoute } from './sealed-space/space-route'
import type { SealedItems } from './sealed-items'
import { answered, unavailable } from './sealed-space/answered'

// The items (日用品・食品), encrypted and answered in this tab. Opened by
// the SealedItemsProvider; the items page sends everything through here.

export const itemsRoute = new SpaceRoute<SealedItems>({
  locked: 'パスワードを入力すると、日用品・食品を表示できます。',
  notOpened: '記録を開けませんでした。ページを再読み込みしてください。',
})

export function itemsFailure(status: number) {
  return new Error(
    status === 400
      ? '入力内容を確認してください。'
      : status === 404
        ? '対象が見つからないか、通知対象ではなくなりました。一覧を更新してください。'
        : status === unavailable.status
          ? '通信に失敗しました。もう一度お試しください。'
          : '保存に失敗しました。もう一度お試しください。',
  )
}

/** One request of the items, answered by the encrypted items. */
export async function itemsRequest<T>(
  path: string,
  options?: { method?: string; body?: string; signal?: AbortSignal },
): Promise<T> {
  const items = await itemsRoute.open()
  const result = await answered(() =>
    items.request(
      options?.method ?? 'GET',
      path,
      options?.body === undefined ? undefined : JSON.parse(options.body),
    ),
  )
  options?.signal?.throwIfAborted()
  if (result.status >= 300) throw itemsFailure(result.status)
  return result.json as T
}
