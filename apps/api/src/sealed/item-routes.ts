import { createRoute, z } from '@hono/zod-openapi'

import type { Context } from 'hono'

import { decimal } from '../http/encoded'
import { body, okResponse } from '../http/openapi-responses'
import type { SealedApp, SealedEnv } from './sealed-app'
import {
  MAX_BATCH,
  id,
  sealedErrors,
  sealedIndex,
  sealedRow,
} from './sealed-schemas'
import { writeSealed } from './write-sealed'

function answer(c: Context<SealedEnv>, result: 'ok' | 'invalid' | 'conflict') {
  if (result === 'invalid') return c.json({ error: 'Invalid request' }, 400)
  if (result === 'conflict')
    return c.json({ error: 'An item or the index changed; read it again' }, 409)
  return c.json({ ok: true as const }, 200)
}

/** PUT /{id} and PUT /: items written together with their index. */
export function routeItemWrites(app: SealedApp) {
  app.openapi(
    createRoute({
      method: 'put',
      path: '/{id}',
      request: {
        params: z.object({ id }),
        ...body(
          z
            .object({
              expectedVersion: decimal,
              item: sealedRow,
              index: sealedIndex,
            })
            .strict(),
        ),
      },
      responses: { 200: okResponse, ...sealedErrors },
    }),
    async (c) => {
      const { expectedVersion, item, index } = c.req.valid('json')
      return answer(
        c,
        await writeSealed(
          c.env.DB,
          c.get('sealedUserId'),
          c.get('sealedPersonaId'),
          [{ id: c.req.valid('param').id, expectedVersion, item }],
          index,
        ),
      )
    },
  )

  app.openapi(
    createRoute({
      method: 'put',
      path: '/',
      request: {
        ...body(
          z
            .object({
              items: z
                .array(
                  z
                    .object({ id, expectedVersion: decimal, item: sealedRow })
                    .strict(),
                )
                .min(1)
                .max(MAX_BATCH),
              index: sealedIndex,
            })
            .strict(),
        ),
      },
      responses: { 200: okResponse, ...sealedErrors },
    }),
    async (c) => {
      const { items, index } = c.req.valid('json')
      return answer(
        c,
        await writeSealed(
          c.env.DB,
          c.get('sealedUserId'),
          c.get('sealedPersonaId'),
          items,
          index,
        ),
      )
    },
  )
}
