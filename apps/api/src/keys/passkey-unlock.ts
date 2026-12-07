import { createRoute, z } from '@hono/zod-openapi'

import type { KeysApp } from './keys-app'
import { base64url, decimal } from '../http/encoded'
import { errorResponse, json } from '../http/openapi-responses'
import { currentKey } from './current-key'
import { keyErrors } from './key-schemas'

// The keys wrapped by a passkey (docs/e2ee-design.md 2.6). The server
// stores the ciphertext only for the user's own passkeys; it cannot open it.

const credentialId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{16,1366}$/)
  .max(1366)
const passkeyUnlockSchema = z
  .object({
    keyVersion: decimal,
    nonce: base64url({ bytes: 24 }),
    ciphertext: base64url({ max: 2048 }),
  })
  .strict()

/** GET and PUT /me/passkey/{credentialId}: the keys wrapped by a passkey. */
export function routePasskeyUnlock(app: KeysApp) {
  app.openapi(
    createRoute({
      method: 'get',
      path: '/me/passkey/{credentialId}',
      request: { params: z.object({ credentialId }) },
      responses: {
        200: json(passkeyUnlockSchema, 'The keys wrapped by this passkey'),
        404: errorResponse('Not wrapped by this passkey (yet)'),
        ...keyErrors,
      },
    }),
    async (c) => {
      const userId = c.get('keysUserId')
      const { credentialId: id } = c.req.valid('param')
      // Only while the passkey is still registered to this user.
      const row = await c.env.DB.prepare(
        `SELECT key_version, nonce, ciphertext FROM passkey_unlock
        WHERE user_id = ? AND credential_id = ? AND EXISTS (
          SELECT 1 FROM passkey
          WHERE passkey.user_id = passkey_unlock.user_id
            AND passkey.credential_id = passkey_unlock.credential_id)`,
      )
        .bind(userId, id)
        .first<{ key_version: number; nonce: string; ciphertext: string }>()
      if (!row) return c.json({ error: 'Not found' }, 404)
      return c.json(
        {
          keyVersion: String(row.key_version),
          nonce: row.nonce,
          ciphertext: row.ciphertext,
        },
        200,
      )
    },
  )
  app.openapi(
    createRoute({
      method: 'put',
      path: '/me/passkey/{credentialId}',
      request: {
        params: z.object({ credentialId }),
        body: {
          required: true,
          content: { 'application/json': { schema: passkeyUnlockSchema } },
        },
      },
      responses: {
        200: json(z.object({ ok: z.literal(true) }), 'Stored'),
        404: errorResponse('Not one of this user’s passkeys'),
        ...keyErrors,
      },
    }),
    async (c) => {
      const userId = c.get('keysUserId')
      const { credentialId: id } = c.req.valid('param')
      const body = c.req.valid('json')
      const key = await currentKey(c.env.DB, userId)
      if (!key || String(key.key_version) !== body.keyVersion)
        return c.json({ error: 'Key version changed' }, 409)
      const result = await c.env.DB.prepare(
        `INSERT INTO passkey_unlock
          (user_id, credential_id, key_version, nonce, ciphertext, updated_at)
        SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (
          SELECT 1 FROM passkey WHERE user_id = ? AND credential_id = ?)
        ON CONFLICT(user_id, credential_id) DO UPDATE SET
          key_version = excluded.key_version, nonce = excluded.nonce,
          ciphertext = excluded.ciphertext, updated_at = excluded.updated_at`,
      )
        .bind(
          userId,
          id,
          key.key_version,
          body.nonce,
          body.ciphertext,
          Date.now(),
          userId,
          id,
        )
        .run()
      if (result.meta.changes !== 1) return c.json({ error: 'Not found' }, 404)
      return c.json({ ok: true as const }, 200)
    },
  )
}
