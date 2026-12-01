import type { PinnedKey, WirePublicKey } from '@shizuku86/e2ee'
import { apiOrigin } from './auth-client'
import { KeyringError, loadCrypto } from './keyring'
import type { VaultContents } from './keyring'

// Invites and verification links (docs/e2ee-design.md 4.1, 4.2) in the
// browser. The secret `s` lives only in the inviter's vault and in the URL
// fragment; who has been verified, with which keys, is kept in each
// person's own vault, never on the server.

export const ACCOUNT_INVITE = 1
export const VERIFY_LINK = 2
export type InviteKind = typeof ACCOUNT_INVITE | typeof VERIFY_LINK

/** An invite this user made, waiting in the vault for the other side. */
interface VaultInvite {
  kind: InviteKind
  secret: string
  /** The signing key the link's `f` names (the proof is bound to it). */
  inviterSigningPublicKey: string
  createdAt: number
}

/** A person verified by an invite or a link, with the keys then pinned. */
export interface Contact extends PinnedKey {
  name: string
  /** invite: I invited them; invited: they invited me; link: a verification link. */
  method: 'invite' | 'invited' | 'link'
  verifiedAt: number
}

/** A verification that failed: the server may have swapped keys. */
export interface VerificationAlert {
  at: number
  name: string
  inviteId: string
}

interface InviteVault extends VaultContents {
  invites?: Record<string, VaultInvite>
  contacts?: Record<string, Contact>
  alerts?: VerificationAlert[]
}

export function vaultInvites(vault: VaultContents | undefined) {
  const v = (vault ?? {}) as InviteVault
  return {
    invites: v.invites ?? {},
    contacts: v.contacts ?? {},
    alerts: v.alerts ?? [],
  }
}

type UpdateVault = (
  change: (vault: VaultContents) => VaultContents | undefined,
) => Promise<VaultContents>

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
      403: 'コードが違うか、この操作はできません。',
      409: '状態が変わりました。ページを開き直してください。',
      410: 'この招待・リンクは使えません（使用済み、期限切れ、取り消し済み、または失敗の回数が上限に達しています）。',
      429: '試行が多すぎます。しばらく待ってからお試しください。',
    }
    throw new InviteError(
      messages[response.status] ?? '処理できませんでした。',
      response.status,
    )
  }
  return response.json() as Promise<T>
}

export interface CreatedInvite {
  url: string
  code: string
  expiresAt: number
}

/**
 * Makes an invite or a link (4.1 step 1): the secret goes into the vault
 * first, then the server hands out the code. If that fails, the secret is
 * taken out again.
 */
export async function createInvite(
  input: {
    kind: InviteKind
    user: string
    signingPublicKey: string
    updateVault: UpdateVault
  },
  origin = window.location.origin,
): Promise<CreatedInvite> {
  const { e2ee, sodium } = await loadCrypto()
  const id = crypto.randomUUID()
  const secret = e2ee.newInviteSecret(sodium)
  await input.updateVault((vault) => {
    const v = vault as InviteVault
    v.invites = {
      ...v.invites,
      [id]: {
        kind: input.kind,
        secret,
        inviterSigningPublicKey: input.signingPublicKey,
        createdAt: Date.now(),
      },
    }
    return v
  })
  let created: { code: string; expiresAt: number }
  try {
    created = await api('', {
      method: 'POST',
      user: input.user,
      body: JSON.stringify({ id, kind: input.kind }),
    })
  } catch (cause) {
    await forgetInvite(input.updateVault, id).catch(() => undefined)
    throw cause
  }
  const path = input.kind === ACCOUNT_INVITE ? 'invite' : 'verify'
  return {
    url: `${origin}/${path}/${id}#${e2ee.inviteFragment(sodium, secret, input.signingPublicKey)}`,
    code: `${created.code.slice(0, 4)}-${created.code.slice(4)}`,
    expiresAt: created.expiresAt,
  }
}

function forgetInvite(updateVault: UpdateVault, id: string) {
  return updateVault((vault) => {
    const v = vault as InviteVault
    if (!v.invites?.[id]) return undefined
    const { [id]: _, ...rest } = v.invites
    v.invites = rest
    return v
  })
}

export interface ServerInvite {
  id: string
  kind: InviteKind
  createdAt: number
  expiresAt: number
  usedAt: number | null
  failedAttempts: number
  invitee: { id: string; name: string } | null
  proof: { proof: string; key: WirePublicKey | null } | null
}

export function listInvites() {
  return api<{ invites: ServerInvite[] }>('').then((body) => body.invites)
}

export async function cancelInvite(
  user: string,
  updateVault: UpdateVault,
  id: string,
) {
  await api(`/${id}`, { method: 'DELETE', user })
  await forgetInvite(updateVault, id)
}

/**
 * I's side (4.1 step 7): checks every answered invite against the secret
 * in the vault, pins the keys that the proof confirms, records an alert for
 * those it does not, and forgets secrets of invites that ended. Then it
 * removes the finished invites from the server.
 */
export async function settleInvites(user: string, updateVault: UpdateVault) {
  const { e2ee, sodium } = await loadCrypto()
  const invites = await listInvites()
  const byId = new Map(invites.map((invite) => [invite.id, invite]))
  const finished: string[] = []
  const now = Date.now()
  await updateVault((vault) => {
    const v = vault as InviteVault
    const pending = { ...v.invites }
    let changed = false
    finished.length = 0
    for (const [id, mine] of Object.entries(pending)) {
      const server = byId.get(id)
      // Cancelled elsewhere, or expired without being used.
      if (!server || (!server.usedAt && server.expiresAt <= now)) {
        delete pending[id]
        if (server) finished.push(id)
        changed = true
        continue
      }
      if (!server.proof || !server.invitee) continue
      const name = server.invitee.name
      try {
        if (!server.proof.key) throw new Error('no key')
        const pinned = e2ee.acceptInvitee(sodium, {
          inviteId: id,
          secret: mine.secret,
          inviterSigningPublicKey: mine.inviterSigningPublicKey,
          inviteeAuthUserId: server.invitee.id,
          invitee: server.proof.key,
          proof: server.proof.proof,
        })
        v.contacts = {
          ...v.contacts,
          [server.invitee.id]: {
            ...pinned,
            name,
            method: mine.kind === ACCOUNT_INVITE ? 'invite' : 'link',
            verifiedAt: now,
          },
        }
      } catch {
        v.alerts = [...(v.alerts ?? []), { at: now, name, inviteId: id }]
      }
      delete pending[id]
      finished.push(id)
      changed = true
    }
    if (!changed) return undefined
    v.invites = pending
    return v
  })
  for (const id of finished)
    await api(`/${id}`, { method: 'DELETE', user }).catch(() => undefined)
  return invites.filter((invite) => !finished.includes(invite.id))
}

export function dismissAlert(
  updateVault: UpdateVault,
  alert: VerificationAlert,
) {
  return updateVault((vault) => {
    const v = vault as InviteVault
    const alerts = (v.alerts ?? []).filter(
      (item) => !(item.inviteId === alert.inviteId && item.at === alert.at),
    )
    if (alerts.length === (v.alerts ?? []).length) return undefined
    v.alerts = alerts
    return v
  })
}

/** Creates the account an invite is for (4.1 step 3); signs it in. */
export function redeemInvite(
  id: string,
  input: { code: string; name: string; email: string; password: string },
) {
  return api<{ userId: string }>(`/${id}/redeem`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

/** Uses a verification link with its code (4.2). */
export function claimLink(id: string, user: string, code: string) {
  return api(`/${id}/claim`, {
    method: 'POST',
    user,
    body: JSON.stringify({ code }),
  })
}

export function fetchInviter(id: string) {
  return api<{
    kind: InviteKind
    inviter: { id: string; name: string }
    key: WirePublicKey | null
    proofSent: boolean
  }>(`/${id}/inviter`)
}

/**
 * N's side (4.1 steps 5 and 6): checks I's keys against `f`, pins them,
 * then sends the proof for N's own keys. Throws `InviterMismatch` when the
 * keys do not match the link, without pinning or sending anything.
 */
export async function answerInvite(input: {
  id: string
  fragment: { secret: string; inviterFingerprint: string }
  user: string
  account: { keyVersion: string } & WirePublicKey
  updateVault: UpdateVault
}) {
  const { e2ee, sodium } = await loadCrypto()
  const inviter = await fetchInviter(input.id)
  if (!inviter.key) throw new InviterMismatch(inviter.inviter.name)
  let pinned: PinnedKey
  try {
    pinned = e2ee.acceptInviter(
      sodium,
      inviter.inviter.id,
      inviter.key,
      input.fragment.inviterFingerprint,
    )
  } catch {
    throw new InviterMismatch(inviter.inviter.name)
  }
  const now = Date.now()
  await input.updateVault((vault) => {
    const v = vault as InviteVault
    const known = v.contacts?.[inviter.inviter.id]
    if (
      known &&
      known.signingPublicKey === pinned.signingPublicKey &&
      known.receivingPublicKey === pinned.receivingPublicKey
    )
      return undefined
    v.contacts = {
      ...v.contacts,
      [inviter.inviter.id]: {
        ...pinned,
        name: inviter.inviter.name,
        method: inviter.kind === ACCOUNT_INVITE ? 'invited' : 'link',
        verifiedAt: now,
      },
    }
    return v
  })
  if (!inviter.proofSent) {
    const proof = e2ee.makeInviteProof(sodium, {
      inviteId: input.id,
      secret: input.fragment.secret,
      inviterSigningPublicKey: pinned.signingPublicKey,
      inviteeAuthUserId: input.user,
      invitee: input.account,
    })
    await api(`/${input.id}/proof`, {
      method: 'POST',
      user: input.user,
      body: JSON.stringify({ keyVersion: input.account.keyVersion, proof }),
    })
  }
  return { inviter: inviter.inviter, pinned }
}

export class InviterMismatch extends Error {
  constructor(readonly inviterName: string) {
    super('inviter key does not match the link')
  }
}

export { KeyringError }
