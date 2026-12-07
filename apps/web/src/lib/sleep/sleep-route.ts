import { answered, unavailable } from '../sealed-space/answered'
import { SpaceRoute } from '../sealed-space/space-route'
import type { SleepEngine } from './sleep-types'

/** Opened by the SealedSleepProvider; everything here goes through it. */
export const sleepRoute = new SpaceRoute<SleepEngine>({
  locked: 'パスワードを入力すると、睡眠の記録を表示できます。',
  notOpened: '睡眠の記録を開けませんでした。ページを再読み込みしてください。',
})

function failure(status: number) {
  return new Error(
    status === 400
      ? '少なくとも一方の日時を入力し、両方ある場合は起床を就寝より後にしてください。'
      : status === 404
        ? '記録が見つかりません。一覧を更新してください。'
        : status === 409
          ? '別の画面で記録が変わりました。一覧を更新してください。'
          : status === unavailable.status
            ? '通信に失敗しました。もう一度お試しください。'
            : '保存に失敗しました。もう一度お試しください。',
  )
}

/** One request of the sleep records (or `/settings`), answered here. */
export async function sleepRequest<T>(
  path: string,
  options?: { method?: string; body?: string; signal?: AbortSignal },
): Promise<T> {
  const engine = await sleepRoute.open()
  const body =
    typeof options?.body === 'string' ? JSON.parse(options.body) : undefined
  const result = await answered(() =>
    /^\/settings(\?|$)/.test(path)
      ? engine.settings(options?.method ?? 'GET', body)
      : engine.request(options?.method ?? 'GET', path, body),
  )
  options?.signal?.throwIfAborted()
  if (result.status >= 300) throw failure(result.status)
  return result.json as T
}
