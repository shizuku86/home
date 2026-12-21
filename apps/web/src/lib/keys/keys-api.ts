import { apiJson } from '../api/api-request'
import type { ApiInit } from '../api/api-fetch'
import { KeyringError } from './keyring-error'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
/** A request to the keys API (`/api/v1/keys`); refused, it throws. */
export function api(path: string, init: ApiInit = {}) {
  return apiJson<unknown>(`/keys${path}`, init, {
    messages: {
      409: say('keys-api.text'),
    },
    fallback: say('keys-api.fallback'),
    // Only a conflict keeps its status: it is retried (write-vault).
    error: (message, status) =>
      new KeyringError(message, status === 409 ? 409 : undefined),
  })
}
