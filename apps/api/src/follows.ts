import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { currentKey } from './keys'
import { actingPersona } from './personas'
import { iconUrl } from './profiles'

// Follows (docs/e2ee-design.md 4.9). Someone asks to follow; the person
// followed accepts or refuses. Only accepted followers may be given the
// key of the followee's followers audience (sealed.ts checks this), and
// ending a follow takes back the follower's grants at once.
//
// The accounts are few and invited by the operator, so every signed-in
// user sees everyone's display name, to find whom to follow.

export const ASKED = 1
export const ACCEPTED = 2

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})
const error = z.object({ error: z.string() })
const errors = {
  400: json(error, 'Invalid request'),
  401: json(error, 'Unauthorized'),
  404: json(error, 'Not found'),
  409: json(error, 'The signed-in user changed'),
}
const ok = json(z.object({ ok: z.literal(true) }), 'Done')
const userId = z.string().min(1).max(64)
const relation = z.enum(['none', 'asked', 'accepted'])

/**
 * `followUserId` is the persona the request acts as (follows are between
 * personas, docs/accounts-design.md 6.1); `followOwnerId` is the user.
 */
type Env = {
  Bindings: AuthBindings
  Variables: { followUserId: string; followOwnerId: string }
}

export const followsApp = new OpenAPIHono<Env>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})
followsApp.use('*', async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  // As in keys.ts: a write names the user it was prepared for.
  if (c.req.method !== 'GET') {
    const expected = c.req.header('X-Expected-User')
    if (!expected) return c.json({ error: 'Invalid request' }, 400)
    if (expected !== session.user.id)
      return c.json({ error: 'The signed-in user changed' }, 409)
  }
  const persona = await actingPersona(
    c.env.DB,
    session.user.id,
    c.req.header('X-Persona'),
  )
  if (!persona) return c.json({ error: 'Not your persona' }, 403)
  c.set('followUserId', persona)
  c.set('followOwnerId', session.user.id)
  c.header('Cache-Control', 'no-store')
  return next()
})

const statusName = (status: number | null): z.infer<typeof relation> =>
  status === ACCEPTED ? 'accepted' : status === ASKED ? 'asked' : 'none'

/**
 * Takes back what `followerId` was given in `followeeId`'s audiences. The
 * owner's browser drops them from its signed statement on its next sync.
 */
function revokeGrants(c: Context<Env>, followerId: string, followeeId: string) {
  return c.env.DB.prepare(
    `DELETE FROM audience_member WHERE member_id = ? AND audience_id IN
      (SELECT id FROM audience WHERE persona_id = ?)`,
  ).bind(followerId, followeeId)
}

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
      `SELECT u.id, u.name, mine.status AS following, theirs.status AS follower,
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

followsApp.openapi(
  createRoute({
    method: 'get',
    path: '/people/{id}/key',
    request: { params: z.object({ id: userId }) },
    responses: {
      200: json(
        z.object({
          keyVersion: z.string(),
          signingPublicKey: z.string(),
          receivingPublicKey: z.string(),
          createdAt: z.string(),
          signature: z.string(),
        }),
        'Their current public keys, self-signed (checked by the browser)',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const key = await currentKey(c.env.DB, c.req.valid('param').id)
    if (!key) return c.json({ error: 'Not found' }, 404)
    return c.json(
      {
        keyVersion: String(key.key_version),
        signingPublicKey: key.signing_public,
        receivingPublicKey: key.receiving_public,
        createdAt: String(key.certificate_created_at),
        signature: key.signature,
      },
      200,
    )
  },
)

followsApp.openapi(
  createRoute({
    method: 'put',
    path: '/following/{id}',
    request: { params: z.object({ id: userId }) },
    responses: { 200: ok, ...errors },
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

followsApp.openapi(
  createRoute({
    method: 'delete',
    path: '/following/{id}',
    request: { params: z.object({ id: userId }) },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const me = c.get('followUserId')
    const { id } = c.req.valid('param')
    await c.env.DB.batch([
      c.env.DB.prepare(
        `DELETE FROM follow WHERE follower_id = ? AND followee_id = ?`,
      ).bind(me, id),
      revokeGrants(c, me, id),
    ])
    return c.json({ ok: true as const }, 200)
  },
)

followsApp.openapi(
  createRoute({
    method: 'put',
    path: '/followers/{id}',
    request: { params: z.object({ id: userId }) },
    responses: { 200: ok, ...errors },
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

followsApp.openapi(
  createRoute({
    method: 'delete',
    path: '/followers/{id}',
    request: { params: z.object({ id: userId }) },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const me = c.get('followUserId')
    const { id } = c.req.valid('param')
    await c.env.DB.batch([
      c.env.DB.prepare(
        `DELETE FROM follow WHERE follower_id = ? AND followee_id = ?`,
      ).bind(id, me),
      revokeGrants(c, id, me),
    ])
    return c.json({ ok: true as const }, 200)
  },
)
