import { useEffect, useState } from 'react'

import { apiOrigin } from './auth-client'
import type { FoodKind, SealedFood } from './sealed-food'

// Where the meal and cooking records are read and written: the plaintext
// API until they move to encrypted storage (docs/e2ee-design.md stage 7),
// then the encrypted records, answered in this tab. Set by the
// SealedFoodProvider; the meals page sends everything through here.

export type FoodRoute =
  { kind: 'server' } | { kind: 'sealed'; food: SealedFood } | { kind: 'locked' }

let route: Promise<FoodRoute> = Promise.resolve({ kind: 'server' })
let shown: FoodRoute | undefined = { kind: 'server' }
const listeners = new Set<() => void>()

/** A route not known yet (a promise) holds the requests until it is. */
export function setFoodRoute(next: FoodRoute | Promise<FoodRoute>) {
  route = Promise.resolve(next)
  const known = next instanceof Promise ? undefined : next
  const same =
    known?.kind === shown?.kind &&
    (known?.kind !== 'sealed' ||
      shown?.kind !== 'sealed' ||
      known.food === shown.food)
  shown = known
  if (!same)
    queueMicrotask(() => {
      for (const listener of listeners) listener()
    })
}

/** Where the records are now ('opening' while not known). */
export function useFoodRoute(): FoodRoute['kind'] | 'opening' {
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

/** The keys are closed: the records cannot be read in this tab. */
export class FoodLocked extends Error {
  constructor() {
    super('パスワードを入力すると、食事・自炊の記録を表示できます。')
  }
}

export function foodFailure(status: number) {
  return new Error(
    status === 401
      ? '再度ログインしてください。'
      : status === 400
        ? '入力内容を確認してください。'
        : status === 404
          ? '記録が見つかりません。一覧を更新してください。'
          : status === 410
            ? 'ページを再読み込みしてください。'
            : '通信に失敗しました。もう一度お試しください。',
  )
}

/** How long a request waits for the records to open before failing. */
export const FOOD_OPEN_TIMEOUT_MS = 20_000

async function routeInTime(): Promise<FoodRoute> {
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
          FOOD_OPEN_TIMEOUT_MS,
        )
      }),
    ])
    if (target.kind === 'locked') throw new FoodLocked()
    return target
  } finally {
    clearTimeout(timer)
  }
}

/** One request of the meals or cooking API, wherever the records are. */
export async function foodRequest<T>(
  kind: FoodKind,
  path: string,
  options?: { method?: string; body?: string; signal?: AbortSignal },
): Promise<T> {
  const target = await routeInTime()
  if (target.kind === 'sealed') {
    const result = await target.food.request(
      kind,
      options?.method ?? 'GET',
      path,
      options?.body === undefined ? undefined : JSON.parse(options.body),
    )
    options?.signal?.throwIfAborted()
    if (result.status >= 300) throw foodFailure(result.status)
    return result.json as T
  }
  const response = await fetch(`${apiOrigin}/api/v1/${kind}${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw foodFailure(response.status)
  return (await response.json()) as T
}

const photosBase = (kind: FoodKind, id: string) =>
  `${apiOrigin}/api/v1/${kind}/${encodeURIComponent(id)}/photos`

/** Adds a photo to a record; throws when it was not added. */
export async function foodAddPhoto(
  kind: FoodKind,
  id: string,
  blob: Blob,
): Promise<{ id: string; url: string }> {
  const target = await routeInTime()
  if (target.kind === 'sealed') {
    const result = await target.food.addPhoto(kind, id, blob)
    if (result.status !== 201) throw foodFailure(result.status)
    return result.json as { id: string; url: string }
  }
  const response = await fetch(photosBase(kind, id), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': blob.type },
    body: blob,
  })
  if (!response.ok) throw foodFailure(response.status)
  return (await response.json()) as { id: string; url: string }
}

/** Removes a photo; one already gone counts as removed. */
export async function foodRemovePhoto(
  kind: FoodKind,
  id: string,
  photoId: string,
) {
  const target = await routeInTime()
  if (target.kind === 'sealed') {
    const result = await target.food.removePhoto(kind, id, photoId)
    if (result.status !== 204 && result.status !== 404)
      throw foodFailure(result.status)
    return
  }
  const response = await fetch(
    `${photosBase(kind, id)}/${encodeURIComponent(photoId)}`,
    { method: 'DELETE', credentials: 'include' },
  )
  if (!response.ok && response.status !== 404)
    throw foodFailure(response.status)
}

/** The URL an <img> shows for a photo: encrypted ones are opened here. */
export async function foodPhotoUrl(url: string) {
  if (!url.startsWith('sealed-photo:')) return url
  const target = await routeInTime()
  if (target.kind !== 'sealed') throw new Error('Not a sealed photo')
  return target.food.photoUrl(url)
}
