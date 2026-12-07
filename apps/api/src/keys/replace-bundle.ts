import { createRoute, z } from '@hono/zod-openapi'

import type { KeysApp } from './keys-app'
import { decimal } from '../http/encoded'
import { json } from '../http/openapi-responses'
import { currentKey } from './current-key'
import { bundleSchema, keyErrors } from './key-schemas'

/** PUT /me/bundle: a key bundle replaced (a new password or recovery key). */
export function routeReplaceBundle(app: KeysApp) {
  app.openapi(
    createRoute({
      method: 'put',
      path: '/me/bundle',
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: z
                .object({
                  keyVersion: decimal,
                  expectedRevision: decimal,
                  bundle: bundleSchema,
                })
                .strict(),
            },
          },
        },
      },
      responses: {
        200: json(z.object({ ok: z.literal(true) }), 'Replaced'),
        ...keyErrors,
      },
    }),
    async (c) => {
      const userId = c.get('keysUserId')
      const { keyVersion, expectedRevision, bundle } = c.req.valid('json')
      const key = await currentKey(c.env.DB, userId)
      if (!key || String(key.key_version) !== keyVersion)
        return c.json({ error: 'Key version changed' }, 409)
      const result = await c.env.DB.prepare(
        `UPDATE key_bundle SET kdf = ?, opslimit = ?, memlimit = ?, salt = ?,
          nonce = ?, ciphertext = ?, revision = revision + 1, updated_at = ?
        WHERE user_id = ? AND key_version = ? AND kind = ? AND revision = ?`,
      )
        .bind(
          bundle.kdf,
          Number(bundle.opslimit),
          Number(bundle.memlimit),
          bundle.salt,
          bundle.nonce,
          bundle.ciphertext,
          Date.now(),
          userId,
          key.key_version,
          bundle.kind,
          Number(expectedRevision),
        )
        .run()
      // Another tab or device replaced it after this one read it.
      if (result.meta.changes !== 1)
        return c.json({ error: 'The bundle changed; read it again' }, 409)
      return c.json({ ok: true as const }, 200)
    },
  )
}
