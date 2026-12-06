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
  init: {
    method?: string
    user?: string
    json?: unknown
    body?: Blob
    /** An added account to act as (A2); the main one without it. */
    persona?: string
  } = {},
) {
  const headers: Record<string, string> = {}
  if (init.user) headers['X-Expected-User'] = init.user
  if (init.persona) headers['X-Persona'] = init.persona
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
        : response.status === 403
          ? 'このアカウントは見つかりませんでした。削除されたかもしれません。'
          : response.status === 413 || response.status === 415
            ? 'この画像は使えません。JPEG・PNG・WebPの画像を選んでください。'
            : '保存できませんでした。通信を確かめて、もう一度お試しください。',
    )
  return response
}

export async function myProfile(persona?: string) {
  return (await (await call('/me', { persona })).json()) as Profile
}

export async function saveProfile(
  user: string,
  input: { name: string; bio: string },
  persona?: string,
) {
  await call('/me', { method: 'PUT', user, json: input, persona })
}

export async function saveIcon(user: string, icon: Blob, persona?: string) {
  const response = await call('/me/icon', {
    method: 'PUT',
    user,
    body: icon,
    persona,
  })
  return ((await response.json()) as { iconUrl: string }).iconUrl
}

export async function removeIcon(user: string, persona?: string) {
  await call('/me/icon', { method: 'DELETE', user, persona })
}

// The signed-in user's own profile, shared by the account menu and the
// profile page so a change shows everywhere at once.
let mine: { user: string; profile: Profile } | undefined
// Bumped by every save and sign-out: a read started before it is stale.
let generation = 0
let reading: Promise<void> | undefined
const listeners = new Set<() => void>()

function announce() {
  for (const listener of listeners) listener()
}

/** The profile as last read or saved, if it is this user's. */
export function knownProfile(user: string | undefined) {
  return user && mine?.user === user ? mine.profile : undefined
}

/** Called after the profile page saves, so the menu follows at once. */
export function rememberProfile(profile: Profile) {
  generation++
  mine = { user: profile.id, profile }
  announce()
}

/** On sign-out: the next account starts from nothing. */
export function forgetProfile() {
  generation++
  mine = undefined
  reading = undefined
  announce()
}

/** Reads the profile again; a save made meanwhile wins. */
export function refreshProfile(user: string) {
  if (reading) return reading
  const started = generation
  const promise = myProfile()
    .then((profile) => {
      if (generation === started && profile.id === user) {
        mine = { user, profile }
        announce()
      }
    })
    // The menu falls back to the session's name; opening it retries.
    .catch(() => undefined)
    .finally(() => {
      if (reading === promise) reading = undefined
    })
  reading = promise
  return promise
}

/** The signed-in user's profile, read when the page shows it. */
export function useMyProfile(user: string | undefined) {
  const [, rerender] = useState(0)
  useEffect(() => {
    const listener = () => rerender((n) => n + 1)
    listeners.add(listener)
    if (user) void refreshProfile(user)
    return () => {
      listeners.delete(listener)
    }
  }, [user])
  return knownProfile(user)
}
