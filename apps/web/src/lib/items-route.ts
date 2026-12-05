import { useEffect, useState } from 'react'

import { apiOrigin } from './auth-client'
import type { SealedItems } from './sealed-items'

// Where the items (日用品・食品) are read and written: the plaintext API
// until they move to encrypted storage (docs/e2ee-design.md stage 8), then
// the encrypted items, answered in this tab. Set by the
// SealedItemsProvider; the items page sends everything through here.

export type ItemsRoute =
  | { kind: 'server' }
  | { kind: 'sealed'; items: SealedItems }
  | { kind: 'locked' }

let route: Promise<ItemsRoute> = Promise.resolve({ kind: 'server' })
let shown: ItemsRoute | undefined = { kind: 'server' }
const listeners = new Set<() => void>()

/** A route not known yet (a promise) holds the requests until it is. */
export function setItemsRoute(next: ItemsRoute | Promise<ItemsRoute>) {
  route = Promise.resolve(next)
  const known = next instanceof Promise ? undefined : next
  const same =
    known?.kind === shown?.kind &&
    (known?.kind !== 'sealed' ||
      shown?.kind !== 'sealed' ||
      known.items === shown.items)
  shown = known
  if (!same)
    queueMicrotask(() => {
      for (const listener of listeners) listener()
    })
}

/** Where the items are now ('opening' while not known). */
export function useItemsRoute(): ItemsRoute['kind'] | 'opening' {
  const [, rerender] = useState(0)
  useEffect(() => {
    const listener = () => rerender((n) => n + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return shown?.kind ?? 'opening'
}

/** The keys are closed: the items cannot be read in this tab. */
export class ItemsLocked extends Error {
  constructor() {
    super('パスワードを入力すると、日用品・食品を表示できます。')
  }
}

export function itemsFailure(status: number) {
  return new Error(
    status === 401
      ? '再度ログインしてください。'
      : status === 400
        ? '入力内容を確認してください。'
        : status === 404
          ? '対象が見つからないか、通知対象ではなくなりました。一覧を更新してください。'
          : status === 410
            ? 'ページを再読み込みしてください。'
            : '通信に失敗しました。もう一度お試しください。',
  )
}

/** How long a request waits for the items to open before failing. */
export const ITEMS_OPEN_TIMEOUT_MS = 20_000

async function routeInTime(): Promise<ItemsRoute> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const target = await Promise.race([
      route,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                '記録を開けませんでした。ページを再読み込みしてください。',
              ),
            ),
          ITEMS_OPEN_TIMEOUT_MS,
        )
      }),
    ])
    if (target.kind === 'locked') throw new ItemsLocked()
    return target
  } finally {
    clearTimeout(timer)
  }
}

/** One request of the items API, wherever the items are. */
export async function itemsRequest<T>(
  path: string,
  options?: { method?: string; body?: string; signal?: AbortSignal },
): Promise<T> {
  const target = await routeInTime()
  if (target.kind === 'sealed') {
    const result = await target.items.request(
      options?.method ?? 'GET',
      path,
      options?.body === undefined ? undefined : JSON.parse(options.body),
    )
    options?.signal?.throwIfAborted()
    if (result.status >= 300) throw itemsFailure(result.status)
    return result.json as T
  }
  const response = await fetch(`${apiOrigin}/api/v1/items${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw itemsFailure(response.status)
  return (response.status === 204 ? null : await response.json()) as T
}
