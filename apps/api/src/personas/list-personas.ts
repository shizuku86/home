import { createRoute, z } from '@hono/zod-openapi'
import { json } from '../http/openapi-responses'
import { iconUrl } from '../profiles/icon-url'
import { publicVisibility } from './persona-rules'
import { personaErrors } from './personas-app'
import type { PersonasApp } from './personas-app'

const personaSchema = z.object({
  id: z.string(),
  handle: z.string(),
  name: z.string(),
  bio: z.string(),
  iconUrl: z.string().nullable(),
  /** The first persona: the user's own, which cannot be deleted. */
  first: z.boolean(),
  /** Shown to anyone at portfolio.shizuku86.com/@handle (A3). */
  public: z.boolean(),
})

export function routeListPersonas(personasApp: PersonasApp) {
  personasApp.openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: {
        200: json(
          z.object({ personas: z.array(personaSchema) }),
          'The signed-in user’s personas, the first one first',
        ),
        ...personaErrors,
      },
    }),
    async (c) => {
      const me = c.get('personasUserId')
      const { results } = await c.env.DB.prepare(
        `SELECT id, handle, name, bio, icon_type, icon_version, visibility
      FROM persona
      WHERE user_id = ?1 ORDER BY id <> ?1, created_at, id`,
      )
        .bind(me)
        .all<{
          id: string
          handle: string
          name: string
          bio: string
          icon_type: string | null
          icon_version: number
          visibility: number
        }>()
      return c.json(
        {
          personas: results.map((row) => ({
            id: row.id,
            handle: row.handle,
            name: row.name,
            bio: row.bio,
            iconUrl: iconUrl(c.env, row.id, row),
            first: row.id === me,
            public: row.visibility === publicVisibility,
          })),
        },
        200,
      )
    },
  )
}
