import { createRoute, z } from '@hono/zod-openapi'
import { json } from '../http/openapi-responses'
import { iconUrl } from '../profiles/icon-url'
import { errors, relation, statusName } from './follows-app'
import type { FollowsApp } from './follows-app'

/** Everyone else, with how they and I follow each other. */
export function routeListPeople(followsApp: FollowsApp) {
  followsApp.openapi(
    createRoute({
      method: 'get',
      path: '/people',
      responses: {
        200: json(
          z.object({
            people: z.array(
              z.object({
                id: z.string(),
                name: z.string(),
                /** Their ID, shown as @handle. */
                handle: z.string(),
                /** Their self-introduction; empty if none (profiles.ts). */
                bio: z.string(),
                iconUrl: z.string().nullable(),
                /** Whether I follow them. */
                following: relation,
                /** Whether they follow me. */
                follower: relation,
              }),
            ),
          }),
          'Everyone else, and how they and I follow each other',
        ),
        ...errors,
      },
    }),
    async (c) => {
      const me = c.get('followUserId')
      const { results } = await c.env.DB.prepare(
        `SELECT u.id, u.name, u.handle, mine.status AS following, theirs.status AS follower,
          u.bio, u.icon_type, u.icon_version
        FROM persona u
        LEFT JOIN follow mine ON mine.follower_id = ?1 AND mine.followee_id = u.id
        LEFT JOIN follow theirs
          ON theirs.follower_id = u.id AND theirs.followee_id = ?1
        WHERE u.user_id <> ?2 ORDER BY u.name, u.id`,
      )
        .bind(me, c.get('followOwnerId'))
        .all<{
          id: string
          name: string
          handle: string
          following: number | null
          follower: number | null
          bio: string | null
          icon_type: string | null
          icon_version: number | null
        }>()
      return c.json(
        {
          people: results.map((row) => ({
            id: row.id,
            name: row.name,
            handle: row.handle,
            bio: row.bio ?? '',
            iconUrl: iconUrl(c.env, row.id, row),
            following: statusName(row.following),
            follower: statusName(row.follower),
          })),
        },
        200,
      )
    },
  )
}
