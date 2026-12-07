import { createRoute, z } from '@hono/zod-openapi'

import type { KeysApp } from './keys-app'
import { decimal } from '../http/encoded'
import { json } from '../http/openapi-responses'
import { keyErrors, vaultSchema } from './key-schemas'

/** PUT /me/vault: the vault written over the version read. */
export function routeWriteVault(app: KeysApp) {
  app.openapi(
    createRoute({
      method: 'put',
      path: '/me/vault',
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: z
                .object({
                  keyVersion: decimal,
                  expectedVersion: decimal,
                  vault: vaultSchema,
                })
                .strict(),
            },
          },
        },
      },
      responses: {
        200: json(z.object({ ok: z.literal(true) }), 'Updated'),
        ...keyErrors,
      },
    }),
    async (c) => {
      const userId = c.get('keysUserId')
      const { keyVersion, expectedVersion, vault } = c.req.valid('json')
      // Versions only go up by one, from the version the browser read (8.5).
      if (BigInt(vault.version) !== BigInt(expectedVersion) + 1n)
        return c.json({ error: 'Invalid request' }, 400)
      const result = await c.env.DB.prepare(
        `UPDATE vault SET version = ?, nonce = ?, ciphertext = ?, updated_at = ?
        WHERE user_id = ? AND key_version = ? AND version = ?`,
      )
        .bind(
          Number(vault.version),
          vault.nonce,
          vault.ciphertext,
          Date.now(),
          userId,
          Number(keyVersion),
          Number(expectedVersion),
        )
        .run()
      if (result.meta.changes !== 1)
        return c.json({ error: 'The vault changed; read it again' }, 409)
      return c.json({ ok: true as const }, 200)
    },
  )
}
