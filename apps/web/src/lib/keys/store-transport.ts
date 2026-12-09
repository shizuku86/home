import type { StoreTransport } from '@shizuku86/e2ee'

import { apiFetch } from '../api/api-fetch'
import { KeyringError } from './keyring-error'

/**
 * How the encrypted store reaches the API: as `user`, only while `open`
 * (the keys it was made with are still the ones in this tab). Writes name
 * the user, so a session switched meanwhile is refused. With `persona`, it
 * acts as that added account (`X-Persona`).
 */
export function storeTransport(
  user: string,
  open: () => boolean,
  persona?: string,
): StoreTransport {
  return {
    request: async (path, init = {}) => {
      if (!open()) throw new KeyringError('先にパスワードを入力してください。')
      const method = init.method ?? 'GET'
      const response = await apiFetch(path, {
        method,
        user: method === 'GET' ? undefined : user,
        persona,
        json: init.body,
      })
      return {
        status: response.status,
        json: await response.json().catch(() => null),
      }
    },
  }
}
