import { createRoute, z } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { handle, personaErrors, personaIdParam } from './personas-app'
import type { PersonasApp } from './personas-app'

export function routePutHandle(personasApp: PersonasApp) {
  personasApp.openapi(
    createRoute({
      method: 'put',
      path: '/{id}/handle',
      request: {
        params: personaIdParam,
        body: {
          required: true,
          content: {
            'application/json': { schema: z.object({ handle }).strict() },
          },
        },
      },
      responses: { 200: okResponse, ...personaErrors },
    }),
    async (c) => {
      const me = c.get('personasUserId')
      try {
        // The old handle is free again at once; its URLs stop working (8章).
        const result = await c.env.DB.prepare(
          `UPDATE persona SET handle = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`,
        )
          .bind(
            c.req.valid('json').handle,
            Date.now(),
            c.req.valid('param').id,
            me,
          )
          .run()
        if (result.meta.changes !== 1)
          return c.json({ error: 'Not found' }, 404)
      } catch {
        return c.json({ error: 'The handle is taken' }, 409)
      }
      return c.json({ ok: true as const }, 200)
    },
  )
}
