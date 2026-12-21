import { apiJson } from './api/api-request'
import type { ApiInit } from './api/api-fetch'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
// Invites: one short link lets one new account sign up (only the operator
// invites). See apps/api/src/invites.ts.

function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  return apiJson<T>(`/invites${path}`, init, {
    messages: {
      403: say('invites.text'),
      409: say('invites.text-2'),
      410: say('invites.text-3'),
      429: say('invites.text-4'),
    },
    fallback: say('invites.fallback'),
  })
}

/** The address to send: short enough to read out or type. */
export function inviteUrl(id: string) {
  return `${window.location.origin}/i/${id}`
}

export function createInvite(user: string) {
  return api<{ id: string; expiresAt: number }>('', {
    method: 'POST',
    user,
  })
}

export interface ServerInvite {
  id: string
  createdAt: number
  expiresAt: number
  usedAt: number | null
  invitee: { id: string; name: string } | null
}

export function listInvites() {
  return api<{ invites: ServerInvite[] }>('')
}

export function cancelInvite(id: string, user: string) {
  return api(`/${id}`, { method: 'DELETE', user })
}

/** Who sent the invite; throws (410) if it cannot be used. */
export function fetchInvite(id: string) {
  return api<{ inviter: string }>(`/${id}`)
}

export function redeemInvite(
  id: string,
  input: { name: string; email: string; password: string },
) {
  return api<{ userId: string }>(`/${id}/redeem`, {
    method: 'POST',
    json: input,
  })
}
