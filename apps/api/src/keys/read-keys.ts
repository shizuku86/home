import { createRoute, z } from '@hono/zod-openapi'

import type { KeysApp } from './keys-app'
import { json } from '../http/openapi-responses'
import { currentKey } from './current-key'
import type { BundleRow, VaultRow } from './key-rows'
import { keyErrors, storedAccountSchema } from './key-schemas'

/** GET /me: the user's keys, key bundles and vault. */
export function routeReadKeys(app: KeysApp) {
  app.openapi(
    createRoute({
      method: 'get',
      path: '/me',
      responses: {
        200: json(
          z.object({ account: storedAccountSchema.nullable() }),
          'The signed-in user’s keys, or null before they are set up',
        ),
        ...keyErrors,
      },
    }),
    async (c) => {
      const userId = c.get('keysUserId')
      const key = await currentKey(c.env.DB, userId)
      if (!key) return c.json({ account: null }, 200)
      const [bundles, vault] = await Promise.all([
        c.env.DB.prepare(
          `SELECT revision, kind, kdf, opslimit, memlimit, salt, nonce, ciphertext
          FROM key_bundle WHERE user_id = ? AND key_version = ? ORDER BY kind`,
        )
          .bind(userId, key.key_version)
          .all<BundleRow>(),
        c.env.DB.prepare(
          `SELECT version, nonce, ciphertext FROM vault
          WHERE user_id = ? AND key_version = ?`,
        )
          .bind(userId, key.key_version)
          .first<VaultRow>(),
      ])
      if (!vault || bundles.results.length !== 2)
        return c.json({ account: null }, 200)
      return c.json(
        {
          account: {
            keyVersion: String(key.key_version),
            signingPublicKey: key.signing_public,
            receivingPublicKey: key.receiving_public,
            createdAt: String(key.certificate_created_at),
            signature: key.signature,
            bundles: bundles.results.map((row) => ({
              revision: String(row.revision),
              kind: row.kind as 1 | 2,
              kdf: row.kdf as 1 | 2,
              opslimit: String(row.opslimit),
              memlimit: String(row.memlimit),
              salt: row.salt,
              nonce: row.nonce,
              ciphertext: row.ciphertext,
            })),
            vault: {
              version: String(vault.version),
              nonce: vault.nonce,
              ciphertext: vault.ciphertext,
            },
          },
        },
        200,
      )
    },
  )
}
