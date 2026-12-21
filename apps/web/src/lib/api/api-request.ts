import { ApiError } from './api-error'
import { apiFetch } from './api-fetch'
import type { ApiInit } from './api-fetch'

import { textOf } from '../text/text'
import apiText from '../../text/api.gen'

const say = textOf(apiText)
/** What a refusal is said as: by status, or `fallback`. */
export interface ApiFailure {
  messages?: Partial<Record<number, string>>
  fallback: string
  /** The error to throw; an ApiError without it. */
  error?: (message: string, status: number) => Error
}

/** Said when the session switched in another tab (409 on a write). */
export const SESSION_CHANGED = () => say('api-request.session-changed')

/** Sends a request (see `apiFetch`); a refusal throws, said as `failure`. */
export async function apiRequest(
  path: string,
  init: ApiInit,
  failure: ApiFailure,
): Promise<Response> {
  const response = await apiFetch(path, init)
  if (response.ok) return response
  throw refusal(failure, response.status)
}

/** The error a refusal with `status` is thrown as, said as `failure`. */
export function refusal(failure: ApiFailure, status: number): Error {
  const message = failure.messages?.[status] ?? failure.fallback
  return failure.error
    ? failure.error(message, status)
    : new ApiError(message, status)
}

/** Sends a request and reads its JSON answer (see `apiRequest`). */
export async function apiJson<T>(
  path: string,
  init: ApiInit,
  failure: ApiFailure,
): Promise<T> {
  return (await (await apiRequest(path, init, failure)).json()) as T
}
