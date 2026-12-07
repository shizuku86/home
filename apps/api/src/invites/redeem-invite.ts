import { createRoute, z } from '@hono/zod-openapi'
import { createAuth } from '../auth'
import { body, json } from '../http/openapi-responses'
import { ACCOUNT_INVITE, inviteId } from './invite-ids'
import { inviteErrors } from './invites-app'
import type { InvitesApp } from './invites-app'
import { inviteUseAllowed } from './invite-use'

export function routeRedeemInvite(invitesApp: InvitesApp) {
  invitesApp.openapi(
    createRoute({
      method: 'post',
      path: '/{id}/redeem',
      request: {
        params: z.object({ id: inviteId }),
        ...body(
          z
            .object({
              name: z.string().trim().min(1).max(100),
              email: z.string().email().max(254),
              password: z.string().min(12).max(128),
            })
            .strict(),
        ),
      },
      responses: {
        201: json(
          z.object({ userId: z.string() }),
          'The account was created and signed in',
        ),
        ...inviteErrors,
      },
    }),
    async (c) => {
      const refused = await inviteUseAllowed(c)
      if (refused) return refused
      const { id } = c.req.valid('param')
      const input = c.req.valid('json')
      const now = Date.now()
      // Only one request can take the invite.
      const claimed = await c.env.DB.prepare(
        `UPDATE invite SET used_at = ?
      WHERE id = ? AND kind = ? AND used_at IS NULL AND expires_at > ?`,
      )
        .bind(now, id, ACCOUNT_INVITE, now)
        .run()
      if (claimed.meta.changes !== 1)
        return c.json({ error: 'This invite cannot be used' }, 410)
      const release = () =>
        c.env.DB.prepare(
          `UPDATE invite SET used_at = NULL
        WHERE id = ? AND used_at = ? AND used_by IS NULL`,
        )
          .bind(id, now)
          .run()
      let response: Response
      try {
        response = await createAuth(c.env, {
          invitedEmail: input.email,
        }).api.signUpEmail({
          body: {
            email: input.email,
            password: input.password,
            name: input.name,
          },
          headers: c.req.raw.headers,
          asResponse: true,
        })
      } catch {
        response = new Response(null, { status: 500 })
      }
      const created = response.ok
        ? (await response.json<{ user?: { id?: string } }>()).user?.id
        : undefined
      if (!created) {
        // Let the invite be used again, e.g. with another e-mail address.
        await release()
        return c.json({ error: 'The account could not be created' }, 409)
      }
      // Bookkeeping: the account exists and is signed in either way, so a
      // failure here must not turn into an error that leaves the new user
      // stranded.
      try {
        await c.env.DB.prepare(`UPDATE invite SET used_by = ? WHERE id = ?`)
          .bind(created, id)
          .run()
      } catch (cause) {
        console.error('Recording the used invite failed', cause)
      }
      for (const cookie of response.headers.getSetCookie())
        c.header('Set-Cookie', cookie, { append: true })
      return c.json({ userId: created }, 201)
    },
  )
}
