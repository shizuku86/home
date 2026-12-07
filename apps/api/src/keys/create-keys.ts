import { createRoute, z } from '@hono/zod-openapi'

import type { KeysApp } from './keys-app'
import { json } from '../http/openapi-responses'
import { currentKey } from './current-key'
import { PASSWORD, RECOVERY, accountSchema, keyErrors } from './key-schemas'

/** POST /me: the keys made the first time. */
export function routeCreateKeys(app: KeysApp) {
  app.openapi(
    createRoute({
      method: 'post',
      path: '/me',
      request: {
        body: {
          required: true,
          content: { 'application/json': { schema: accountSchema } },
        },
      },
      responses: {
        201: json(z.object({ ok: z.literal(true) }), 'Created'),
        ...keyErrors,
      },
    }),
    async (c) => {
      const userId = c.get('keysUserId')
      const account = c.req.valid('json')
      const kinds = account.bundles.map((bundle) => bundle.kind).sort()
      if (
        account.keyVersion !== '1' ||
        account.vault.version !== '1' ||
        kinds[0] !== PASSWORD ||
        kinds[1] !== RECOVERY
      )
        return c.json({ error: 'Invalid request' }, 400)
      if (await currentKey(c.env.DB, userId))
        return c.json({ error: 'Keys are already set up' }, 409)
      const now = Date.now()
      try {
        await c.env.DB.batch([
          c.env.DB.prepare(
            `INSERT INTO user_key (user_id, key_version, signing_public,
              receiving_public, certificate_created_at, signature, created_at)
            VALUES (?, 1, ?, ?, ?, ?, ?)`,
          ).bind(
            userId,
            account.signingPublicKey,
            account.receivingPublicKey,
            Number(account.createdAt),
            account.signature,
            now,
          ),
          ...account.bundles.map((bundle) =>
            c.env.DB.prepare(
              `INSERT INTO key_bundle (user_id, key_version, kind, kdf, opslimit,
                memlimit, salt, nonce, ciphertext, updated_at)
              VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).bind(
              userId,
              bundle.kind,
              bundle.kdf,
              Number(bundle.opslimit),
              Number(bundle.memlimit),
              bundle.salt,
              bundle.nonce,
              bundle.ciphertext,
              now,
            ),
          ),
          c.env.DB.prepare(
            `INSERT INTO vault (user_id, key_version, version, nonce, ciphertext,
              updated_at) VALUES (?, 1, 1, ?, ?, ?)`,
          ).bind(userId, account.vault.nonce, account.vault.ciphertext, now),
        ])
      } catch {
        // A concurrent setup won the primary keys.
        return c.json({ error: 'Keys are already set up' }, 409)
      }
      return c.json({ ok: true as const }, 201)
    },
  )
}
