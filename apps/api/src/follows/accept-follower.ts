import { createRoute, z } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { errors, userId } from './follows-app'
import type { FollowsApp } from './follows-app'
import { ASKED, ACCEPTED } from './follow-status'

/** Accepts someone's request to follow. */
export function routeAcceptFollower(followsApp: FollowsApp) {
  followsApp.openapi(
    createRoute({
      method: 'put',
      path: '/followers/{id}',
      request: { params: z.object({ id: userId }) },
      responses: { 200: okResponse, ...errors },
    }),
    async (c) => {
      const me = c.get('followUserId')
      const result = await c.env.DB.prepare(
        `UPDATE follow SET status = ?, accepted_at = ?
        WHERE follower_id = ? AND followee_id = ? AND status = ?`,
      )
        .bind(ACCEPTED, Date.now(), c.req.valid('param').id, me, ASKED)
        .run()
      if (result.meta.changes !== 1) {
        const row = await c.env.DB.prepare(
          `SELECT status FROM follow WHERE follower_id = ? AND followee_id = ?`,
        )
          .bind(c.req.valid('param').id, me)
          .first<{ status: number }>()
        if (row?.status !== ACCEPTED) return c.json({ error: 'Not found' }, 404)
      }
      return c.json({ ok: true as const }, 200)
    },
  )
}
