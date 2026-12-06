import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'

// Account keys for end-to-end encryption (docs/e2ee-design.md stage 2).
// The browser creates and opens everything; the server only stores public
// keys and ciphertext for the signed-in user and refuses malformed or
// out-of-order writes. It cannot read the master password, the recovery
// key, the secrets or the vault.

const MiB = 1024 * 1024
const PASSWORD = 1
const RECOVERY = 2
const ARGON2ID13 = 1
const NO_KDF = 2
const ZERO_SALT = 'AAAAAAAAAAAAAAAAAAAAAA' // 16 zero bytes

/** Unpadded base64url of exactly `bytes` bytes, or of at most `max` bytes. */
export function base64url(limits: { bytes?: number; max?: number }) {
  return z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine((value) => {
      if (value.length % 4 === 1) return false
      const length = Math.floor((value.length * 3) / 4)
      if (limits.bytes !== undefined) return length === limits.bytes
      return length <= (limits.max ?? 0)
    })
}
export const decimal = z.string().regex(/^(0|[1-9][0-9]{0,15})$/)

const bundleFields = z.object({
  kind: z.union([z.literal(PASSWORD), z.literal(RECOVERY)]),
  kdf: z.union([z.literal(ARGON2ID13), z.literal(NO_KDF)]),
  opslimit: decimal,
  memlimit: decimal,
  salt: base64url({ bytes: 16 }),
  nonce: base64url({ bytes: 24 }),
  ciphertext: base64url({ max: 2048 }),
})
const bundleSchema = bundleFields
  .strict()
  // Only the combinations of appendix A.4 (checked again by the browser).
  .refine((bundle) => {
    const ops = Number(bundle.opslimit)
    const mem = Number(bundle.memlimit)
    if (bundle.kind === PASSWORD)
      return (
        bundle.kdf === ARGON2ID13 &&
        ops >= 2 &&
        ops <= 10 &&
        mem >= 32 * MiB &&
        mem <= 256 * MiB
      )
    return (
      bundle.kdf === NO_KDF &&
      ops === 0 &&
      mem === 0 &&
      bundle.salt === ZERO_SALT
    )
  })
const vaultSchema = z
  .object({
    version: decimal,
    nonce: base64url({ bytes: 24 }),
    ciphertext: base64url({ max: MiB }),
  })
  .strict()
const accountSchema = z
  .object({
    keyVersion: decimal,
    signingPublicKey: base64url({ bytes: 32 }),
    receivingPublicKey: base64url({ bytes: 32 }),
    createdAt: decimal,
    signature: base64url({ bytes: 64 }),
    bundles: z.array(bundleSchema).length(2),
    vault: vaultSchema,
  })
  .strict()

/** What a read returns: the stored bundles with their revision. */
const storedAccountSchema = accountSchema.extend({
  bundles: z.array(bundleFields.extend({ revision: decimal })),
})

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})
const error = z.object({ error: z.string() })
const errors = {
  400: json(error, 'Invalid request'),
  401: json(error, 'Unauthorized'),
  409: json(error, 'The stored state changed or already exists'),
}

type UserKeyRow = {
  key_version: number
  signing_public: string
  receiving_public: string
  certificate_created_at: number
  signature: string
}
type BundleRow = {
  revision: number
  kind: number
  kdf: number
  opslimit: number
  memlimit: number
  salt: string
  nonce: string
  ciphertext: string
}
type VaultRow = { version: number; nonce: string; ciphertext: string }

export const keysApp = new OpenAPIHono<{
  Bindings: AuthBindings
  Variables: { keysUserId: string }
}>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})
keysApp.use('*', async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  // Every write names the user the browser prepared it for. If the session
  // switched to someone else in between (another tab), the write would put
  // one user's keys on another account: refuse it.
  if (c.req.method !== 'GET') {
    const expected = c.req.header('X-Expected-User')
    if (!expected) return c.json({ error: 'Invalid request' }, 400)
    if (expected !== session.user.id)
      return c.json({ error: 'The signed-in user changed' }, 409)
  }
  c.set('keysUserId', session.user.id)
  // Key material is never cached by the browser or a proxy.
  c.header('Cache-Control', 'no-store')
  return next()
})

export async function currentKey(db: D1Database, userId: string) {
  return db
    .prepare(
      `SELECT key_version, signing_public, receiving_public,
        certificate_created_at, signature
      FROM user_key WHERE user_id = ? AND replaced_at IS NULL
      ORDER BY key_version DESC LIMIT 1`,
    )
    .bind(userId)
    .first<UserKeyRow>()
}

keysApp.openapi(
  createRoute({
    method: 'get',
    path: '/me',
    responses: {
      200: json(
        z.object({ account: storedAccountSchema.nullable() }),
        'The signed-in user’s keys, or null before they are set up',
      ),
      ...errors,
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

keysApp.openapi(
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
      ...errors,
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

keysApp.openapi(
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
      ...errors,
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

keysApp.openapi(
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
      ...errors,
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

keysApp.openapi(
  createRoute({
    method: 'get',
    path: '/me/passkey/{credentialId}',
    request: { params: z.object({ credentialId }) },
    responses: {
      200: json(passkeyUnlockSchema, 'The keys wrapped by this passkey'),
      404: json(error, 'Not wrapped by this passkey (yet)'),
      ...errors,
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

keysApp.openapi(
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
      404: json(error, 'Not one of this user’s passkeys'),
      ...errors,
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
