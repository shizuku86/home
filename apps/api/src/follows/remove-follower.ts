import { createRoute, z } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { errors, userId } from './follows-app'
import type { FollowsApp } from './follows-app'
import { revokeGrants } from './revoke-grants'

/** Ends someone's follow, taking back what they were given. */
export function routeRemoveFollower(followsApp: FollowsApp) {
  followsApp.openapi(
    createRoute({
      method: 'delete',
      path: '/followers/{id}',
      request: { params: z.object({ id: userId }) },
      responses: { 200: okResponse, ...errors },
    }),
    async (c) => {
      const me = c.get('followUserId')
      const { id } = c.req.valid('param')
      await c.env.DB.batch([
        c.env.DB.prepare(
          `DELETE FROM follow WHERE follower_id = ? AND followee_id = ?`,
        ).bind(id, me),
        revokeGrants(c.env.DB, id, me),
      ])
      return c.json({ ok: true as const }, 200)
    },
  )
}
