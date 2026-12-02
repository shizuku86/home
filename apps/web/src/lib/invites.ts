import { apiOrigin } from './auth-client'

// Invites: one short link lets one new account sign up (only the operator
// invites). See apps/api/src/invites.ts.

export class InviteError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

async function api<T>(
  path: string,
  init: RequestInit & { user?: string } = {},
): Promise<T> {
  const { user, ...rest } = init
  const response = await fetch(`${apiOrigin}/api/v1/invites${path}`, {
    credentials: 'include',
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { 'X-Expected-User': user } : {}),
      ...rest.headers,
    },
  })
  if (!response.ok) {
    const messages: Record<number, string> = {
      403: '招待できるのは管理者だけです。',
      409: 'アカウントを作れませんでした。このメールアドレスはすでに使われている可能性があります。',
      410: 'この招待は使えません（使用済み、期限切れ、または取り消し済みです）。',
      429: '試行が多すぎます。しばらく待ってからお試しください。',
    }
    throw new InviteError(
      messages[response.status] ?? '処理できませんでした。',
      response.status,
    )
  }
  return response.json() as Promise<T>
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
    body: JSON.stringify(input),
  })
}
