import { useEffect, useState } from 'react'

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

// The signed-in user's own profile, shared by the account menu and the
// profile page so a change shows everywhere at once.
let mine: { user: string; profile: Profile } | undefined
let loading: { user: string; promise: Promise<void> } | undefined
const listeners = new Set<() => void>()

function announce() {
  for (const listener of listeners) listener()
}

/** Called after the profile page saves, so the menu follows at once. */
export function rememberProfile(user: string, change: Partial<Profile>) {
  if (mine?.user !== user) return
  mine = { user, profile: { ...mine.profile, ...change } }
  announce()
}

function load(user: string) {
  if (loading?.user === user) return
  const promise = myProfile()
    .then((profile) => {
      if (loading?.promise === promise && profile.id === user) {
        mine = { user, profile }
        announce()
      }
    })
    // The menu falls back to the session's name; the next visit retries.
    .catch(() => {
      if (loading?.promise === promise) loading = undefined
    })
  loading = { user, promise }
}

/** The signed-in user's profile, loaded once per account. */
export function useMyProfile(user: string | undefined) {
  const [, rerender] = useState(0)
  useEffect(() => {
    const listener = () => rerender((n) => n + 1)
    listeners.add(listener)
    if (user && mine?.user !== user) load(user)
    return () => {
      listeners.delete(listener)
    }
  }, [user])
  return user && mine?.user === user ? mine.profile : undefined
}
