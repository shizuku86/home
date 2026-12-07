import { createRoute, z } from '@hono/zod-openapi'
import { json } from '../http/openapi-responses'
import { ACCOUNT_INVITE } from './invite-ids'
import { inviteErrors, signedIn } from './invites-app'
import type { InvitesApp } from './invites-app'

export function routeListInvites(invitesApp: InvitesApp) {
  invitesApp.openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: {
        200: json(
          z.object({
            invites: z.array(
              z.object({
                id: z.string(),
                createdAt: z.number(),
                expiresAt: z.number(),
                usedAt: z.number().nullable(),
                invitee: z
                  .object({ id: z.string(), name: z.string() })
                  .nullable(),
              }),
            ),
          }),
          'The invites the signed-in user created',
        ),
        ...inviteErrors,
      },
    }),
    async (c) => {
      const user = await signedIn(c, false)
      if (user instanceof Response) return user
      const { results } = await c.env.DB.prepare(
        `SELECT i.id, i.created_at, i.expires_at, i.used_at, i.used_by,
        u.name AS invitee_name
      FROM invite i LEFT JOIN persona u ON u.id = i.used_by
      WHERE i.inviter_id = ? AND i.kind = ? ORDER BY i.created_at DESC`,
      )
        .bind(user.id, ACCOUNT_INVITE)
        .all<{
          id: string
          created_at: number
          expires_at: number
          used_at: number | null
          used_by: string | null
          invitee_name: string | null
        }>()
      return c.json(
        {
          invites: results.map((row) => ({
            id: row.id,
            createdAt: row.created_at,
            expiresAt: row.expires_at,
            usedAt: row.used_at,
            invitee: row.used_by
              ? { id: row.used_by, name: row.invitee_name ?? '' }
              : null,
          })),
        },
        200,
      )
    },
  )
}
