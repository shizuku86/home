import { createRoute, z } from '@hono/zod-openapi'
import { isOwner } from '../auth'
import { json } from '../http/openapi-responses'
import { ACCOUNT_INVITE, newId } from './invite-ids'
import { inviteErrors, signedIn } from './invites-app'
import type { InvitesApp } from './invites-app'

const TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_OPEN = 20

export function routeCreateInvite(invitesApp: InvitesApp) {
  invitesApp.openapi(
    createRoute({
      method: 'post',
      path: '/',
      responses: {
        201: json(
          z.object({ id: z.string(), expiresAt: z.number() }),
          'Created',
        ),
        ...inviteErrors,
      },
    }),
    async (c) => {
      const user = await signedIn(c, true)
      if (user instanceof Response) return user
      if (!isOwner(c.env, user))
        return c.json({ error: 'Only the operator invites new accounts' }, 403)
      const now = Date.now()
      const open = await c.env.DB.prepare(
        `SELECT COUNT(*) AS n FROM invite
      WHERE inviter_id = ? AND used_at IS NULL AND expires_at > ?`,
      )
        .bind(user.id, now)
        .first<{ n: number }>()
      if ((open?.n ?? 0) >= MAX_OPEN)
        return c.json({ error: 'Too many open invites' }, 429)
      const id = newId()
      const expiresAt = now + TTL_MS
      // No code any more: the column stays for the table's older rows.
      await c.env.DB.prepare(
        `INSERT INTO invite (id, inviter_id, kind, code_hmac, created_at,
        expires_at) VALUES (?, ?, ?, '', ?, ?)`,
      )
        .bind(id, user.id, ACCOUNT_INVITE, now, expiresAt)
        .run()
      return c.json({ id, expiresAt }, 201)
    },
  )
}
