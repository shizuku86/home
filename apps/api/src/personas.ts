import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import type { PhotoBindings } from './record-photos'
import { base64url, decimal } from './keys'
import { trustedOrigins } from './origins'
import { cleanText, iconUrl, maxNameLength } from './profiles'

// Personas (顔, docs/accounts-design.md 3章): a user has one or more, and
// other users see personas only. The first has the user's own ID and keys;
// each other one has an ID and keys of its own, so that other users cannot
// tell two personas are one person (3.2, 3.3). The browser makes a
// persona's keys and keeps the secrets in the user's vault; the server
// keeps the public keys.

/** At most this many personas per user, the first included. */
export const maxPersonas = 5

/** Handles: lowercase ASCII letters, digits and `_`, 3 to 20 long (8章). */
export const handlePattern = /^[a-z0-9_]{3,20}$/

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})
const error = z.object({ error: z.string() })
const errors = {
  400: json(error, 'Invalid request'),
  401: json(error, 'Unauthorized'),
  403: json(error, 'Forbidden'),
  404: json(error, 'Not found'),
  409: json(error, 'Conflict'),
}
const ok = json(z.object({ ok: z.literal(true) }), 'Done')
const uuid = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  )
const handle = z.string().regex(handlePattern)

/**
 * The persona a request acts as: the `X-Persona` header, when it names one
 * of the signed-in user's personas; the first persona (the user's own ID)
 * without it. Undefined when it names a persona that is not theirs.
 */
export async function actingPersona(
  db: D1Database,
  userId: string,
  header: string | undefined,
) {
  if (!header || header === userId) return userId
  const row = await db
    .prepare(`SELECT id FROM persona WHERE id = ? AND user_id = ?`)
    .bind(header, userId)
    .first<{ id: string }>()
  return row?.id
}

type Env = { Bindings: PhotoBindings; Variables: { personasUserId: string } }

export const personasApp = new OpenAPIHono<Env>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})

personasApp.use('*', async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  if (c.req.method !== 'GET') {
    // As in profiles.ts: only the web app, for the user it prepared it for.
    const origin = c.req.header('Origin')
    if (!origin || !trustedOrigins(c.env).includes(origin))
      return c.json({ error: 'Untrusted origin' }, 403)
    const expected = c.req.header('X-Expected-User')
    if (!expected) return c.json({ error: 'Invalid request' }, 400)
    if (expected !== session.user.id)
      return c.json({ error: 'The signed-in user changed' }, 409)
  }
  c.set('personasUserId', session.user.id)
  c.header('Cache-Control', 'no-store')
  return next()
})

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

personasApp.openapi(
  createRoute({
    method: 'get',
    path: '/',
    responses: {
      200: json(
        z.object({ personas: z.array(personaSchema) }),
        'The signed-in user’s personas, the first one first',
      ),
      ...errors,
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

personasApp.openapi(
  createRoute({
    method: 'post',
    path: '/',
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: z
              .object({
                id: uuid,
                name: z.string(),
                handle,
                // The persona's public keys, certified by its signing key
                // (A.2 user-key); the secrets are already in the vault.
                key: z
                  .object({
                    signingPublicKey: base64url({ bytes: 32 }),
                    receivingPublicKey: base64url({ bytes: 32 }),
                    createdAt: decimal,
                    signature: base64url({ bytes: 64 }),
                  })
                  .strict(),
              })
              .strict(),
          },
        },
      },
    },
    responses: { 201: ok, ...errors },
  }),
  async (c) => {
    const me = c.get('personasUserId')
    const input = c.req.valid('json')
    const name = cleanText(input.name, false)
    if (!name || [...name].length > maxNameLength)
      return c.json({ error: 'Invalid request' }, 400)
    const now = Date.now()
    // One batch: the persona, its keys, and the limit checked as it is
    // added (two requests at once cannot both pass it).
    let results
    try {
      results = await c.env.DB.batch([
        c.env.DB.prepare(
          `INSERT INTO persona (id, user_id, handle, name, created_at, updated_at)
        SELECT ?1, ?2, ?3, ?4, ?5, ?5
        WHERE (SELECT COUNT(*) FROM persona WHERE user_id = ?2) < ?6
          AND NOT EXISTS (SELECT 1 FROM persona WHERE handle = ?3)
          AND NOT EXISTS (SELECT 1 FROM persona WHERE id = ?1)`,
        ).bind(input.id, me, input.handle, name, now, maxPersonas),
        c.env.DB.prepare(
          `INSERT INTO user_key (user_id, key_version, signing_public,
          receiving_public, certificate_created_at, signature, created_at)
        SELECT ?, 1, ?, ?, ?, ?, ? WHERE changes() = 1`,
        ).bind(
          input.id,
          input.key.signingPublicKey,
          input.key.receivingPublicKey,
          Number(input.key.createdAt),
          input.key.signature,
          now,
        ),
      ])
    } catch {
      // Another request took the handle or the ID first.
      return c.json({ error: 'The handle is taken' }, 409)
    }
    if (results[0].meta.changes !== 1) {
      const taken = await c.env.DB.prepare(
        `SELECT 1 AS taken FROM persona WHERE handle = ? OR id = ?`,
      )
        .bind(input.handle, input.id)
        .first()
      return taken
        ? c.json({ error: 'The handle is taken' }, 409)
        : c.json({ error: 'Too many personas' }, 403)
    }
    return c.json({ ok: true as const }, 201)
  },
)

personasApp.openapi(
  createRoute({
    method: 'put',
    path: '/{id}/handle',
    request: {
      params: z.object({ id: z.string().min(1).max(64) }),
      body: {
        required: true,
        content: {
          'application/json': { schema: z.object({ handle }).strict() },
        },
      },
    },
    responses: { 200: ok, ...errors },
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
      if (result.meta.changes !== 1) return c.json({ error: 'Not found' }, 404)
    } catch {
      return c.json({ error: 'The handle is taken' }, 409)
    }
    return c.json({ ok: true as const }, 200)
  },
)

/** `persona.visibility`: 1 followers it allowed only, 2 anyone (A3). */
export const publicVisibility = 2

personasApp.openapi(
  createRoute({
    method: 'put',
    path: '/{id}/visibility',
    request: {
      params: z.object({ id: z.string().min(1).max(64) }),
      body: {
        required: true,
        content: {
          'application/json': {
            schema: z.object({ public: z.boolean() }).strict(),
          },
        },
      },
    },
    responses: { 200: ok, ...errors },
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

personasApp.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    request: { params: z.object({ id: z.string().min(1).max(64) }) },
    responses: { 200: ok, ...errors },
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
