import { apiJson } from '../api/api-request'
import type { ApiInit } from '../api/api-fetch'
import { KeyringError } from './keyring-error'

/** A request to the keys API (`/api/v1/keys`); refused, it throws. */
export function api(path: string, init: ApiInit = {}) {
  return apiJson<unknown>(`/keys${path}`, init, {
    messages: {
      409: '別の画面や端末で状態が変わりました。ページを開き直してください。',
    },
    fallback: '保存または読み込みに失敗しました。',
    // Only a conflict keeps its status: it is retried (write-vault).
    error: (message, status) =>
      new KeyringError(message, status === 409 ? 409 : undefined),
  })
}
