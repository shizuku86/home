import { createRoute, z } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { errors, userId } from './follows-app'
import type { FollowsApp } from './follows-app'
import { revokeGrants } from './revoke-grants'

/** Stops following someone, taking back what they were given. */
export function routeDeleteFollowing(followsApp: FollowsApp) {
  followsApp.openapi(
    createRoute({
      method: 'delete',
      path: '/following/{id}',
      request: { params: z.object({ id: userId }) },
      responses: { 200: okResponse, ...errors },
    }),
    async (c) => {
      const me = c.get('followUserId')
      const { id } = c.req.valid('param')
      await c.env.DB.batch([
        c.env.DB.prepare(
          `DELETE FROM follow WHERE follower_id = ? AND followee_id = ?`,
        ).bind(me, id),
        revokeGrants(c.env.DB, me, id),
      ])
      return c.json({ ok: true as const }, 200)
    },
  )
}
