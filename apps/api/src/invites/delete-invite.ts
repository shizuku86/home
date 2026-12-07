import { createRoute, z } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { inviteErrors, signedIn } from './invites-app'
import type { InvitesApp } from './invites-app'

export function routeDeleteInvite(invitesApp: InvitesApp) {
  invitesApp.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      request: { params: z.object({ id: z.string().max(64) }) },
      responses: { 200: okResponse, ...inviteErrors },
    }),
    async (c) => {
      const user = await signedIn(c, true)
      if (user instanceof Response) return user
      await c.env.DB.prepare(
        `DELETE FROM invite WHERE id = ? AND inviter_id = ?`,
      )
        .bind(c.req.valid('param').id, user.id)
        .run()
      return c.json({ ok: true as const }, 200)
    },
  )
}
