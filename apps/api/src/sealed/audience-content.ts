import { createRoute, z } from '@hono/zod-openapi'

import { json } from '../http/openapi-responses'
import { epochsOf } from './epochs'
import type { SealedApp } from './sealed-app'
import { MAX_BATCH, id, sealedErrors } from './sealed-schemas'

type ItemRow = {
  id: string
  owner_id: string
  kind: number
  audience_id: string
  epoch: number
  version: number
  state: number
  content_id: string
  wrap_nonce: string
  wrapped_data_key: string
  content_nonce: string
  ciphertext: string
}
type IndexRow = {
  epoch: number
  version: number
  nonce: string
  body: string
  signature: string
}

/** GET /{id}/content: the indexes and items the user may read. */
export function routeAudienceContent(app: SealedApp) {
  app.openapi(
    createRoute({
      method: 'get',
      path: '/{id}/content',
      request: {
        params: z.object({ id }),
        query: z.object({
          /**
           * Only these items (comma-separated), with every index: what a
           * write needs, without the whole audience.
           */
          only: z
            .string()
            .optional()
            .transform((v) => (v === undefined ? undefined : v.split(',')))
            .pipe(z.array(id).min(1).max(MAX_BATCH).optional()),
        }),
      },
      responses: {
        200: json(
          z.object({
            indexes: z.array(
              z.object({
                epoch: z.string(),
                version: z.string(),
                nonce: z.string(),
                body: z.string(),
                signature: z.string(),
              }),
            ),
            items: z.array(
              z.object({
                id: z.string(),
                ownerId: z.string(),
                kind: z.number(),
                audienceId: z.string(),
                epoch: z.string(),
                version: z.string(),
                state: z.number(),
                contentId: z.string(),
                wrapNonce: z.string(),
                wrappedDataKey: z.string(),
                contentNonce: z.string(),
                ciphertext: z.string(),
              }),
            ),
          }),
          'The indexes and items of the epochs the signed-in user may read',
        ),
        ...sealedErrors,
      },
    }),
    async (c) => {
      const me = c.get('sealedPersonaId')
      const audienceId = c.req.valid('param').id
      const { only } = c.req.valid('query')
      const audience = await c.env.DB.prepare(
        `SELECT persona_id AS owner_id, readable_epochs FROM audience
        WHERE id = ?`,
      )
        .bind(audienceId)
        .first<{ owner_id: string; readable_epochs: string }>()
      if (!audience) return c.json({ error: 'Not found' }, 404)
      let epochs = epochsOf(audience.readable_epochs)
      if (audience.owner_id !== me) {
        const held = await c.env.DB.prepare(
          `SELECT epoch FROM audience_member WHERE audience_id = ? AND member_id = ?`,
        )
          .bind(audienceId, me)
          .all<{ epoch: number }>()
        const mine = new Set(held.results.map((row) => row.epoch))
        epochs = epochs.filter((epoch) => mine.has(epoch))
        if (epochs.length === 0) return c.json({ error: 'Not a member' }, 403)
      }
      const marks = epochs.map(() => '?').join(', ')
      const [indexes, items] = await c.env.DB.batch<Record<string, unknown>>([
        c.env.DB.prepare(
          `SELECT epoch, version, nonce, body, signature FROM owner_index
          WHERE audience_id = ? AND epoch IN (${marks})`,
        ).bind(audienceId, ...epochs),
        c.env.DB.prepare(
          `SELECT id, owner_id, kind, audience_id, epoch, version, state,
            content_id, wrap_nonce, wrapped_data_key, content_nonce, ciphertext
          FROM sealed_item WHERE audience_id = ? AND epoch IN (${marks})
            AND (? IS NULL OR id IN (SELECT value FROM json_each(?)))`,
        ).bind(
          audienceId,
          ...epochs,
          only ? 1 : null,
          JSON.stringify(only ?? []),
        ),
      ])
      return c.json(
        {
          indexes: (indexes.results as IndexRow[]).map((row) => ({
            epoch: String(row.epoch),
            version: String(row.version),
            nonce: row.nonce,
            body: row.body,
            signature: row.signature,
          })),
          items: (items.results as ItemRow[]).map((row) => ({
            id: row.id,
            // The audience's persona: the row's owner is the user, whom
            // other users must not learn (docs/accounts-design.md 3.3).
            ownerId: audience.owner_id,
            kind: row.kind,
            audienceId: row.audience_id,
            epoch: String(row.epoch),
            version: String(row.version),
            state: row.state,
            contentId: row.content_id,
            wrapNonce: row.wrap_nonce,
            wrappedDataKey: row.wrapped_data_key,
            contentNonce: row.content_nonce,
            ciphertext: row.ciphertext,
          })),
        },
        200,
      )
    },
  )
}
