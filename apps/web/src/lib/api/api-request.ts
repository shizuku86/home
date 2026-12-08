import { ApiError } from './api-error'
import { apiFetch } from './api-fetch'
import type { ApiInit } from './api-fetch'

/** What a refusal is said as: by status, or `fallback`. */
export interface ApiFailure {
  messages?: Partial<Record<number, string>>
  fallback: string
  /** The error to throw; an ApiError without it. */
  error?: (message: string, status: number) => Error
}

/** Said when the session switched in another tab (409 on a write). */
export const SESSION_CHANGED =
  '別の画面でログインが変わりました。ページを開き直してください。'

/** Sends a request (see `apiFetch`); a refusal throws, said as `failure`. */
export async function apiRequest(
  path: string,
  init: ApiInit,
  failure: ApiFailure,
): Promise<Response> {
  const response = await apiFetch(path, init)
  if (response.ok) return response
  const message = failure.messages?.[response.status] ?? failure.fallback
  throw failure.error
    ? failure.error(message, response.status)
    : new ApiError(message, response.status)
}

/** Sends a request and reads its JSON answer (see `apiRequest`). */
export async function apiJson<T>(
  path: string,
  init: ApiInit,
  failure: ApiFailure,
): Promise<T> {
  return (await (await apiRequest(path, init, failure)).json()) as T
}
