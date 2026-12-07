import type { StoreTransport } from '@shizuku86/e2ee'

import { apiOrigin } from '../auth-client'
import { KeyringError } from './keyring-error'

/**
 * How the encrypted store reaches the API: as `user`, only while `open`
 * (the keys it was made with are still the ones in this tab). Writes name
 * the user, so a session switched meanwhile is refused.
 */
export function storeTransport(
  user: string,
  open: () => boolean,
): StoreTransport {
  return {
    request: async (path, init = {}) => {
      if (!open()) throw new KeyringError('先にパスワードを入力してください。')
      const method = init.method ?? 'GET'
      const response = await fetch(`${apiOrigin}/api/v1${path}`, {
        method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(method === 'GET' ? {} : { 'X-Expected-User': user }),
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      })
      return {
        status: response.status,
        json: await response.json().catch(() => null),
      }
    },
  }
}
