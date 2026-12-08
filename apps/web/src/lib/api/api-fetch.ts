import { apiOrigin } from '../auth-client'
import { apiRequestInit } from './api-init'
import type { ApiInit } from './api-init'

export type { ApiInit } from './api-init'

/**
 * Sends one request to the API (`path` below `/api/v1`) with the session.
 * The response is returned as it is, refused or not.
 */
export function apiFetch(path: string, init: ApiInit = {}) {
  return fetch(`${apiOrigin}/api/v1${path}`, apiRequestInit(init))
}
