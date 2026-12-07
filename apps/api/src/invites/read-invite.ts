import { createRoute, z } from '@hono/zod-openapi'
import { json } from '../http/openapi-responses'
import { ACCOUNT_INVITE, inviteId } from './invite-ids'
import { inviteErrors } from './invites-app'
import type { InvitesApp } from './invites-app'
import { inviteUseAllowed } from './invite-use'

export function routeReadInvite(invitesApp: InvitesApp) {
  invitesApp.openapi(
    createRoute({
      method: 'get',
      path: '/{id}',
      request: { params: z.object({ id: inviteId }) },
      responses: {
        200: json(
          z.object({ inviter: z.string() }),
          'The invite can be used; who sent it',
        ),
        ...inviteErrors,
      },
    }),
    async (c) => {
      const refused = await inviteUseAllowed(c)
      if (refused) return refused
      const row = await c.env.DB.prepare(
        `SELECT u.name FROM invite i JOIN persona u ON u.id = i.inviter_id
      WHERE i.id = ? AND i.kind = ? AND i.used_at IS NULL
        AND i.expires_at > ?`,
      )
        .bind(c.req.valid('param').id, ACCOUNT_INVITE, Date.now())
        .first<{ name: string }>()
      if (!row) return c.json({ error: 'This invite cannot be used' }, 410)
      return c.json({ inviter: row.name }, 200)
    },
  )
}
