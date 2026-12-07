import { createRoute } from '@hono/zod-openapi'
import { okResponse } from '../http/openapi-responses'
import { personaErrors, personaIdParam } from './personas-app'
import type { PersonasApp } from './personas-app'

export function routeDeletePersona(personasApp: PersonasApp) {
  personasApp.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      request: { params: personaIdParam },
      responses: { 200: okResponse, ...personaErrors },
    }),
    async (c) => {
      const me = c.get('personasUserId')
      const { id } = c.req.valid('param')
      // The first persona is the user (6.1): it stays.
      if (id === me) return c.json({ error: 'The first persona stays' }, 403)
      // Its keys, follows, audiences and their items go with it (cascade).
      const removed = await c.env.DB.prepare(
        `DELETE FROM persona WHERE id = ? AND user_id = ? RETURNING icon_key`,
      )
        .bind(id, me)
        .first<{ icon_key: string | null }>()
      if (!removed) return c.json({ error: 'Not found' }, 404)
      // Its icon too, once nothing points to it.
      if (removed.icon_key)
        await c.env.MEDIA.delete(removed.icon_key).catch(() => undefined)
      return c.json({ ok: true as const }, 200)
    },
  )
}
