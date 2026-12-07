import { apiOrigin } from '../auth-client'
import { KeyringError } from './keyring-error'

/** A request to the keys API (`/api/v1/keys`); refused, it throws. */
export async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${apiOrigin}/api/v1/keys${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (response.status === 409)
    throw new KeyringError(
      '別の画面や端末で状態が変わりました。ページを開き直してください。',
      409,
    )
  if (!response.ok) throw new KeyringError('保存または読み込みに失敗しました。')
  return response.json() as Promise<unknown>
}
