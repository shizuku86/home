import { createRoute, z } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { publicVisibility } from './persona-rules'
import { personaErrors, personaIdParam } from './personas-app'
import type { PersonasApp } from './personas-app'

export function routePutVisibility(personasApp: PersonasApp) {
  personasApp.openapi(
    createRoute({
      method: 'put',
      path: '/{id}/visibility',
      request: {
        params: personaIdParam,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: z.object({ public: z.boolean() }).strict(),
            },
          },
        },
      },
      responses: { 200: okResponse, ...personaErrors },
    }),
    async (c) => {
      const me = c.get('personasUserId')
      const { id } = c.req.valid('param')
      const shown = c.req.valid('json').public
      const db = c.env.DB
      // No longer public: its public copy goes in the same batch, so nothing
      // is served once this answers (4章).
      const [result] = await db.batch([
        db
          .prepare(
            `UPDATE persona SET visibility = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`,
          )
          .bind(shown ? publicVisibility : 1, Date.now(), id, me),
        ...(shown
          ? []
          : [
              db
                .prepare(
                  `DELETE FROM public_shelf WHERE persona_id = ? AND EXISTS
                (SELECT 1 FROM persona WHERE id = ?1 AND user_id = ?)`,
                )
                .bind(id, me),
            ]),
      ])
      if (result.meta.changes !== 1) return c.json({ error: 'Not found' }, 404)
      return c.json({ ok: true as const }, 200)
    },
  )
}
