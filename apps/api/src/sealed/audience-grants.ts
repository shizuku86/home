import { createRoute, z } from '@hono/zod-openapi'

import { base64url, base64urlChars, decimal } from '../http/encoded'
import { body, okResponse } from '../http/openapi-responses'
import { ACCEPTED } from '../follows/follow-status'
import { epochsOf } from './epochs'
import type { SealedApp } from './sealed-app'
import { id, sealedErrors } from './sealed-schemas'

/** PUT /{id}/grants/{epoch}/{memberId}: an epoch's key, sealed to a follower. */
export function routeAudienceGrants(app: SealedApp) {
  app.openapi(
    createRoute({
      method: 'put',
      path: '/{id}/grants/{epoch}/{memberId}',
      request: {
        params: z.object({ id, epoch: decimal, memberId: z.string().min(1) }),
        ...body(
          z
            .object({
              wrappedKey: base64urlChars(512),
              signature: base64url({ bytes: 64 }),
            })
            .strict(),
        ),
      },
      responses: { 200: okResponse, ...sealedErrors },
    }),
    async (c) => {
      const me = c.get('sealedPersonaId')
      const params = c.req.valid('param')
      const input = c.req.valid('json')
      if (params.memberId === me)
        return c.json({ error: 'The owner needs no grant' }, 400)
      const audience = await c.env.DB.prepare(
        `SELECT readable_epochs FROM audience WHERE id = ? AND persona_id = ?`,
      )
        .bind(params.id, me)
        .first<{ readable_epochs: string }>()
      if (!audience) return c.json({ error: 'Not the owner' }, 403)
      if (!epochsOf(audience.readable_epochs).includes(Number(params.epoch)))
        return c.json({ error: 'The epoch is not readable' }, 409)
      // Only to someone who follows the owner, accepted (follows/, 4.9).
      // Checked in the same statement that writes, so a follow ending at the
      // same moment (which deletes the grants) cannot leave one behind.
      let written
      try {
        written = await c.env.DB.prepare(
          `INSERT INTO audience_member (audience_id, epoch, member_id,
            wrapped_key, signature, created_at)
          SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow
            WHERE follower_id = ? AND followee_id = ? AND status = ?)
          ON CONFLICT (audience_id, epoch, member_id) DO UPDATE SET
            wrapped_key = excluded.wrapped_key, signature = excluded.signature`,
        )
          .bind(
            params.id,
            Number(params.epoch),
            params.memberId,
            input.wrappedKey,
            input.signature,
            Date.now(),
            params.memberId,
            me,
            ACCEPTED,
          )
          .run()
      } catch {
        // No such user.
        return c.json({ error: 'Not found' }, 404)
      }
      if (written.meta.changes !== 1)
        return c.json({ error: 'Not an accepted follower' }, 403)
      return c.json({ ok: true as const }, 200)
    },
  )
}
