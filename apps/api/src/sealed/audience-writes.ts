import { createRoute, z } from '@hono/zod-openapi'

import { decimal } from '../http/encoded'
import { body, okResponse } from '../http/openapi-responses'
import { currentKey } from '../keys/current-key'
import { validEpochs } from './epochs'
import type { SealedApp } from './sealed-app'
import { id, sealedErrors, statementFields } from './sealed-schemas'

/** POST / and PUT /{id}: an audience made, or its statement replaced. */
export function routeAudienceWrites(app: SealedApp) {
  app.openapi(
    createRoute({
      method: 'post',
      path: '/',
      request: body(z.object({ id, ...statementFields }).strict()),
      responses: { 201: okResponse, ...sealedErrors },
    }),
    async (c) => {
      const me = c.get('sealedPersonaId')
      const input = c.req.valid('json')
      if (
        input.version !== '1' ||
        !validEpochs(input.writeEpoch, input.readableEpochs)
      )
        return c.json({ error: 'Invalid request' }, 400)
      if (!(await currentKey(c.env.DB, me)))
        return c.json({ error: 'Set up your keys first' }, 409)
      const now = Date.now()
      try {
        await c.env.DB.prepare(
          `INSERT INTO audience (id, owner_id, persona_id, version,
            write_epoch, readable_epochs, statement, signature, created_at,
            updated_at)
          VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            input.id,
            c.get('sealedUserId'),
            me,
            Number(input.writeEpoch),
            input.readableEpochs.join(','),
            input.statement,
            input.signature,
            now,
            now,
          )
          .run()
      } catch {
        return c.json({ error: 'The audience already exists' }, 409)
      }
      return c.json({ ok: true as const }, 201)
    },
  )

  app.openapi(
    createRoute({
      method: 'put',
      path: '/{id}',
      request: {
        params: z.object({ id }),
        ...body(
          z.object({ expectedVersion: decimal, ...statementFields }).strict(),
        ),
      },
      responses: { 200: okResponse, ...sealedErrors },
    }),
    async (c) => {
      const me = c.get('sealedPersonaId')
      const input = c.req.valid('json')
      if (
        BigInt(input.version) !== BigInt(input.expectedVersion) + 1n ||
        !validEpochs(input.writeEpoch, input.readableEpochs)
      )
        return c.json({ error: 'Invalid request' }, 400)
      const result = await c.env.DB.prepare(
        `UPDATE audience SET version = ?, write_epoch = ?, readable_epochs = ?,
          statement = ?, signature = ?, updated_at = ?
        WHERE id = ? AND persona_id = ? AND version = ?`,
      )
        .bind(
          Number(input.version),
          Number(input.writeEpoch),
          input.readableEpochs.join(','),
          input.statement,
          input.signature,
          Date.now(),
          c.req.valid('param').id,
          me,
          Number(input.expectedVersion),
        )
        .run()
      if (result.meta.changes !== 1)
        return c.json({ error: 'The audience changed; read it again' }, 409)
      return c.json({ ok: true as const }, 200)
    },
  )
}
