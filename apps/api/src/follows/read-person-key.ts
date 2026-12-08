import { createRoute, z } from '@hono/zod-openapi'
import { json } from '../http/openapi-responses'
import { currentKey } from '../keys/current-key'
import { errors, userId } from './follows-app'
import type { FollowsApp } from './follows-app'

/** Someone's current public keys, to check before trusting them. */
export function routeReadPersonKey(followsApp: FollowsApp) {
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
}
