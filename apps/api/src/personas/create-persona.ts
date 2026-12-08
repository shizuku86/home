import { createRoute, z } from '@hono/zod-openapi'
import { base64url, decimal } from '../http/encoded'
import { okResponse } from '../http/openapi-responses'
import { cleanText, maxNameLength } from '../profiles/profile-text'
import { maxPersonas } from './persona-rules'
import { handle, personaErrors, uuid } from './personas-app'
import type { PersonasApp } from './personas-app'

export function routeCreatePersona(personasApp: PersonasApp) {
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
      responses: { 201: okResponse, ...personaErrors },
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
}
