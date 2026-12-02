import { apiOrigin } from './auth-client'

// The signed-in user's profile (docs/e2ee-design.md 4.10): display name,
// self-introduction and icon, which every signed-in user sees.

export interface Profile {
  id: string
  name: string
  bio: string
  iconUrl: string | null
}

export const maxNameLength = 40
export const maxBioLength = 400

export class ProfileError extends Error {}

async function call(
  path: string,
  init: { method?: string; user?: string; json?: unknown; body?: Blob } = {},
) {
  const headers: Record<string, string> = {}
  if (init.user) headers['X-Expected-User'] = init.user
  if (init.json !== undefined) headers['Content-Type'] = 'application/json'
  if (init.body) headers['Content-Type'] = init.body.type
  const response = await fetch(`${apiOrigin}/api/v1/profiles${path}`, {
    method: init.method ?? 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  })
  if (!response.ok)
    throw new ProfileError(
      response.status === 409
        ? '別の画面でログインが変わりました。ページを開き直してください。'
        : response.status === 413 || response.status === 415
          ? 'この画像は使えません。JPEG・PNG・WebPの画像を選んでください。'
          : '保存できませんでした。通信を確かめて、もう一度お試しください。',
    )
  return response
}

export async function myProfile() {
  return (await (await call('/me')).json()) as Profile
}

export async function saveProfile(
  user: string,
  input: { name: string; bio: string },
) {
  await call('/me', { method: 'PUT', user, json: input })
}

export async function saveIcon(user: string, icon: Blob) {
  const response = await call('/me/icon', { method: 'PUT', user, body: icon })
  return ((await response.json()) as { iconUrl: string }).iconUrl
}

export async function removeIcon(user: string) {
  await call('/me/icon', { method: 'DELETE', user })
}
