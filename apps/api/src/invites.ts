import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'

import { createAuth, isOwner } from './auth'
import type { AuthBindings } from './auth'
import { currentKey } from './keys'
import { markDerived } from './login-scheme'
import { trustedOrigins } from './origins'

// Invites (docs/e2ee-design.md 4.1) and verification links (4.2).
//
// The browser that creates one keeps the secret `s` in its vault and puts
// it in the URL fragment, which never reaches this server. The server hands
// out a one-time 8-digit code to be passed on by another channel, stores
// only an HMAC of it, and lets the code be tried 5 times within 7 days. It
// relays public keys and the `proof`; it cannot make a valid proof, so
// swapping keys here is detected by the browsers (4.1.1).
//
// Kind 1 creates an account: only the operator may invite, and redeeming
// the invite is the only way to sign up besides the operator's own e-mail.
// Kind 2 verifies two existing accounts to each other.

export const ACCOUNT_INVITE = 1
export const VERIFY_LINK = 2
const TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_ATTEMPTS = 5
const MAX_OPEN = 20

function base64url(bytes: number) {
  return z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine(
      (value) =>
        value.length % 4 !== 1 && Math.floor((value.length * 3) / 4) === bytes,
    )
}
const decimal = z.string().regex(/^(0|[1-9][0-9]{0,15})$/)
const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
const code = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^[0-9]{8}$/))

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})
const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { 'application/json': { schema } } },
})
const error = z.object({ error: z.string() })
const errors = {
  400: json(error, 'Invalid request'),
  401: json(error, 'Unauthorized'),
  403: json(error, 'Not allowed, or a wrong code'),
  409: json(error, 'The stored state changed or already exists'),
  410: json(error, 'The invite is used, expired, cancelled or locked'),
  429: json(error, 'Too many requests'),
}
const ok = json(z.object({ ok: z.literal(true) }), 'Done')

const publicKey = z.object({
  keyVersion: decimal,
  signingPublicKey: z.string(),
  receivingPublicKey: z.string(),
  createdAt: decimal,
  signature: z.string(),
})

type Env = { Bindings: AuthBindings }
type User = { id: string; email: string; name: string }

export const invitesApp = new OpenAPIHono<Env>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})
invitesApp.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  return next()
})

/**
 * The signed-in user. A write must name the user the browser prepared it
 * for (as in keys.ts), so a session switched in another tab cannot act.
 */
async function signedIn(c: Context<Env>, write: boolean) {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  if (write) {
    const expected = c.req.header('X-Expected-User')
    if (!expected) return c.json({ error: 'Invalid request' }, 400)
    if (expected !== session.user.id)
      return c.json({ error: 'The signed-in user changed' }, 409)
  }
  return session.user as User
}

/** Only the web app may try codes, and not too often from one address. */
async function codeAttemptAllowed(c: Context<Env>) {
  const origin = c.req.header('Origin')
  if (!origin || !trustedOrigins(c.env).includes(origin))
    return c.json({ error: 'Untrusted origin' }, 403)
  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
  const { success } = await c.env.AUTH_RATE_LIMITER.limit({
    key: `${ip}:/api/v1/invites/code`,
  })
  if (!success) {
    c.header('Retry-After', '60')
    return c.json({ error: 'Too many requests' }, 429)
  }
  return undefined
}

const encoder = new TextEncoder()

/** HMAC of the code, keyed by the server's secret and bound to the invite. */
async function codeHmac(env: AuthBindings, id: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(env.BETTER_AUTH_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`shizuku86/invite-code/v1\n${id}\n${value}`),
  )
  return btoa(String.fromCharCode(...new Uint8Array(mac)))
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i++)
    difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}

/** A uniformly random 8-digit code. */
function newCode() {
  const limit = 42 * 100_000_000 // the largest multiple of 10^8 below 2^32
  const buffer = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buffer)
    const value = buffer[0]
    if (value < limit) return String(value % 100_000_000).padStart(8, '0')
  }
}

/**
 * Checks a code and, if right, marks the invite used. An attempt is counted
 * before the code is compared, so parallel guesses cannot exceed the limit;
 * a right code takes its attempt back. Only one request can mark it used.
 */
async function useCode(
  env: AuthBindings,
  input: { id: string; kind: number; code: string; usedBy: string | null },
  now: number,
): Promise<'ok' | 'unusable' | 'wrong'> {
  const reserved = await env.DB.prepare(
    `UPDATE invite SET failed_attempts = failed_attempts + 1
    WHERE id = ? AND kind = ? AND used_at IS NULL AND failed_attempts < ?
      AND expires_at > ? AND inviter_id IS NOT ?`,
  )
    .bind(input.id, input.kind, MAX_ATTEMPTS, now, input.usedBy)
    .run()
  if (reserved.meta.changes !== 1) return 'unusable'
  const row = await env.DB.prepare(`SELECT code_hmac FROM invite WHERE id = ?`)
    .bind(input.id)
    .first<{ code_hmac: string }>()
  if (
    !row ||
    !sameText(row.code_hmac, await codeHmac(env, input.id, input.code))
  )
    return 'wrong'
  const claimed = await env.DB.prepare(
    `UPDATE invite SET used_at = ?, used_by = ?,
      failed_attempts = failed_attempts - 1
    WHERE id = ? AND used_at IS NULL`,
  )
    .bind(now, input.usedBy, input.id)
    .run()
  return claimed.meta.changes === 1 ? 'ok' : 'unusable'
}

function codeFailure(c: Context<Env>, result: 'unusable' | 'wrong') {
  return result === 'wrong'
    ? c.json({ error: 'Wrong code' }, 403)
    : c.json({ error: 'This invite cannot be used' }, 410)
}

invitesApp.openapi(
  createRoute({
    method: 'post',
    path: '/',
    request: body(
      z
        .object({
          id: uuid,
          kind: z.union([z.literal(ACCOUNT_INVITE), z.literal(VERIFY_LINK)]),
        })
        .strict(),
    ),
    responses: {
      201: json(
        z.object({ code: z.string(), expiresAt: z.number() }),
        'Created; the code is shown only now',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const user = await signedIn(c, true)
    if (user instanceof Response) return user
    const { id, kind } = c.req.valid('json')
    if (kind === ACCOUNT_INVITE && !isOwner(c.env, user))
      return c.json({ error: 'Only the operator invites new accounts' }, 403)
    // The invited person checks the inviter's keys against the link.
    if (!(await currentKey(c.env.DB, user.id)))
      return c.json({ error: 'Set up your keys first' }, 409)
    const now = Date.now()
    const open = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM invite
      WHERE inviter_id = ? AND used_at IS NULL AND expires_at > ?`,
    )
      .bind(user.id, now)
      .first<{ n: number }>()
    if ((open?.n ?? 0) >= MAX_OPEN)
      return c.json({ error: 'Too many open invites' }, 429)
    const value = newCode()
    const expiresAt = now + TTL_MS
    try {
      await c.env.DB.prepare(
        `INSERT INTO invite (id, inviter_id, kind, code_hmac, created_at,
          expires_at) VALUES (?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          user.id,
          kind,
          await codeHmac(c.env, id, value),
          now,
          expiresAt,
        )
        .run()
    } catch {
      return c.json({ error: 'The invite already exists' }, 409)
    }
    return c.json({ code: value, expiresAt }, 201)
  },
)

type ListRow = {
  id: string
  kind: number
  created_at: number
  expires_at: number
  used_at: number | null
  used_by: string | null
  failed_attempts: number
  proof_key_version: number | null
  proof: string | null
  invitee_name: string | null
  key_version: number | null
  signing_public: string | null
  receiving_public: string | null
  certificate_created_at: number | null
  signature: string | null
}

invitesApp.openapi(
  createRoute({
    method: 'get',
    path: '/',
    responses: {
      200: json(
        z.object({
          invites: z.array(
            z.object({
              id: z.string(),
              kind: z.number(),
              createdAt: z.number(),
              expiresAt: z.number(),
              usedAt: z.number().nullable(),
              failedAttempts: z.number(),
              invitee: z
                .object({ id: z.string(), name: z.string() })
                .nullable(),
              proof: z
                .object({ proof: z.string(), key: publicKey.nullable() })
                .nullable(),
            }),
          ),
        }),
        'The invites and links the signed-in user created',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const user = await signedIn(c, false)
    if (user instanceof Response) return user
    const { results } = await c.env.DB.prepare(
      `SELECT i.id, i.kind, i.created_at, i.expires_at, i.used_at, i.used_by,
        i.failed_attempts, i.proof_key_version, i.proof,
        u.name AS invitee_name, k.key_version, k.signing_public,
        k.receiving_public, k.certificate_created_at, k.signature
      FROM invite i
      LEFT JOIN user u ON u.id = i.used_by
      LEFT JOIN user_key k ON k.user_id = i.used_by
        AND k.key_version = i.proof_key_version
      WHERE i.inviter_id = ? ORDER BY i.created_at DESC`,
    )
      .bind(user.id)
      .all<ListRow>()
    return c.json(
      {
        invites: results.map((row) => ({
          id: row.id,
          kind: row.kind,
          createdAt: row.created_at,
          expiresAt: row.expires_at,
          usedAt: row.used_at,
          failedAttempts: row.failed_attempts,
          invitee: row.used_by
            ? { id: row.used_by, name: row.invitee_name ?? '' }
            : null,
          proof: row.proof
            ? {
                proof: row.proof,
                key:
                  row.key_version === null
                    ? null
                    : {
                        keyVersion: String(row.key_version),
                        signingPublicKey: row.signing_public ?? '',
                        receivingPublicKey: row.receiving_public ?? '',
                        createdAt: String(row.certificate_created_at),
                        signature: row.signature ?? '',
                      },
              }
            : null,
        })),
      },
      200,
    )
  },
)

invitesApp.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    request: { params: z.object({ id: uuid }) },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const user = await signedIn(c, true)
    if (user instanceof Response) return user
    await c.env.DB.prepare(`DELETE FROM invite WHERE id = ? AND inviter_id = ?`)
      .bind(c.req.valid('param').id, user.id)
      .run()
    return c.json({ ok: true as const }, 200)
  },
)

invitesApp.openapi(
  createRoute({
    method: 'post',
    path: '/{id}/redeem',
    request: {
      params: z.object({ id: uuid }),
      ...body(
        z
          .object({
            code,
            name: z.string().trim().min(1).max(100),
            email: z.string().email().max(254),
            password: z.string().min(12).max(128),
          })
          .strict(),
      ),
    },
    responses: {
      201: json(
        z.object({ userId: z.string() }),
        'The account was created and signed in',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const refused = await codeAttemptAllowed(c)
    if (refused) return refused
    const { id } = c.req.valid('param')
    const input = c.req.valid('json')
    const now = Date.now()
    const result = await useCode(
      c.env,
      { id, kind: ACCOUNT_INVITE, code: input.code, usedBy: null },
      now,
    )
    if (result !== 'ok') return codeFailure(c, result)
    const release = () =>
      c.env.DB.prepare(
        `UPDATE invite SET used_at = NULL
        WHERE id = ? AND used_at = ? AND used_by IS NULL`,
      )
        .bind(id, now)
        .run()
    let response: Response
    try {
      response = await createAuth(c.env, {
        invitedEmail: input.email,
      }).api.signUpEmail({
        body: {
          email: input.email,
          password: input.password,
          name: input.name,
        },
        headers: c.req.raw.headers,
        asResponse: true,
      })
    } catch {
      response = new Response(null, { status: 500 })
    }
    const created = response.ok
      ? (await response.json<{ user?: { id?: string } }>()).user?.id
      : undefined
    if (!created) {
      // Let the invite be used again, e.g. with another e-mail address.
      await release()
      return c.json({ error: 'The account could not be created' }, 409)
    }
    // The invite page sends the derived login password (2.5).
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE invite SET used_by = ? WHERE id = ?`).bind(
        created,
        id,
      ),
      markDerived(c.env.DB, created),
    ])
    for (const cookie of response.headers.getSetCookie())
      c.header('Set-Cookie', cookie, { append: true })
    return c.json({ userId: created }, 201)
  },
)

invitesApp.openapi(
  createRoute({
    method: 'post',
    path: '/{id}/claim',
    request: {
      params: z.object({ id: uuid }),
      ...body(z.object({ code }).strict()),
    },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const refused = await codeAttemptAllowed(c)
    if (refused) return refused
    const user = await signedIn(c, true)
    if (user instanceof Response) return user
    const result = await useCode(
      c.env,
      {
        id: c.req.valid('param').id,
        kind: VERIFY_LINK,
        code: c.req.valid('json').code,
        usedBy: user.id,
      },
      Date.now(),
    )
    if (result !== 'ok') return codeFailure(c, result)
    return c.json({ ok: true as const }, 200)
  },
)

invitesApp.openapi(
  createRoute({
    method: 'get',
    path: '/{id}/inviter',
    request: { params: z.object({ id: uuid }) },
    responses: {
      200: json(
        z.object({
          kind: z.number(),
          inviter: z.object({ id: z.string(), name: z.string() }),
          key: publicKey.nullable(),
          proofSent: z.boolean(),
        }),
        'Who made the invite the signed-in user used, with their keys',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const user = await signedIn(c, false)
    if (user instanceof Response) return user
    const row = await c.env.DB.prepare(
      `SELECT i.kind, i.inviter_id, i.proof, u.name FROM invite i
      JOIN user u ON u.id = i.inviter_id
      WHERE i.id = ? AND i.used_by = ?`,
    )
      .bind(c.req.valid('param').id, user.id)
      .first<{
        kind: number
        inviter_id: string
        proof: string | null
        name: string
      }>()
    if (!row) return c.json({ error: 'This invite cannot be used' }, 410)
    const key = await currentKey(c.env.DB, row.inviter_id)
    return c.json(
      {
        kind: row.kind,
        inviter: { id: row.inviter_id, name: row.name },
        key: key
          ? {
              keyVersion: String(key.key_version),
              signingPublicKey: key.signing_public,
              receivingPublicKey: key.receiving_public,
              createdAt: String(key.certificate_created_at),
              signature: key.signature,
            }
          : null,
        proofSent: row.proof !== null,
      },
      200,
    )
  },
)

invitesApp.openapi(
  createRoute({
    method: 'post',
    path: '/{id}/proof',
    request: {
      params: z.object({ id: uuid }),
      ...body(z.object({ keyVersion: decimal, proof: base64url(32) }).strict()),
    },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const user = await signedIn(c, true)
    if (user instanceof Response) return user
    const { keyVersion, proof } = c.req.valid('json')
    const key = await currentKey(c.env.DB, user.id)
    if (!key || String(key.key_version) !== keyVersion)
      return c.json({ error: 'Key version changed' }, 409)
    const result = await c.env.DB.prepare(
      `UPDATE invite SET proof = ?, proof_key_version = ?
      WHERE id = ? AND used_by = ? AND proof IS NULL`,
    )
      .bind(proof, key.key_version, c.req.valid('param').id, user.id)
      .run()
    if (result.meta.changes !== 1)
      return c.json({ error: 'The proof was already sent' }, 409)
    return c.json({ ok: true as const }, 200)
  },
)
