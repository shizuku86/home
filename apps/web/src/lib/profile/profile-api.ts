import { apiRequest, SESSION_CHANGED } from '../api/api-request'
import type { ApiInit } from '../api/api-fetch'

import { textOf } from '../text/text'
import profileText from '../../text/profile.gen'

const say = textOf(profileText)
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

const unusableImage = () => say('profile-api.unusable-image')

function call(path: string, init: ApiInit = {}) {
  return apiRequest(`/profiles${path}`, init, {
    messages: {
      409: SESSION_CHANGED(),
      403: say('profile-api.text'),
      413: unusableImage(),
      415: unusableImage(),
    },
    fallback: say('profile-api.fallback'),
  })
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
