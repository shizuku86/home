import { createRoute, z } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { errors, userId } from './follows-app'
import type { FollowsApp } from './follows-app'
import { ASKED } from './follow-status'

/** Asks to follow someone. */
export function routePutFollowing(followsApp: FollowsApp) {
  followsApp.openapi(
    createRoute({
      method: 'put',
      path: '/following/{id}',
      request: { params: z.object({ id: userId }) },
      responses: { 200: okResponse, ...errors },
    }),
    async (c) => {
      const me = c.get('followUserId')
      const { id } = c.req.valid('param')
      if (id === me) return c.json({ error: 'Invalid request' }, 400)
      try {
        // Not one's own other persona: the people list leaves them out too.
        await c.env.DB.prepare(
          `INSERT INTO follow (follower_id, followee_id, status, created_at)
          SELECT ?, ?, ?, ? WHERE NOT EXISTS
            (SELECT 1 FROM persona WHERE id = ? AND user_id = ?)
          ON CONFLICT DO NOTHING`,
        )
          .bind(me, id, ASKED, Date.now(), id, c.get('followOwnerId'))
          .run()
      } catch {
        return c.json({ error: 'Not found' }, 404)
      }
      return c.json({ ok: true as const }, 200)
    },
  )
}
