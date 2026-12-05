import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'

import { createAuth, isOwner } from './auth'
import type { AuthBindings } from './auth'
import { markDerived } from './login-scheme'
import { trustedOrigins } from './origins'

// Invites: a short link that lets one new account sign up. Only the
// operator invites. The link is the whole invite (no separate code): this
// is a book database among friends, and ease of use comes first. Accounts
// trust each other's keys as the server hands them out (docs/e2ee-design.md
// 4.1).

export const ACCOUNT_INVITE = 1
const TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_OPEN = 20
/**
 * Unambiguous lowercase letters and digits; 10 of them are ~49 bits. Short
 * on purpose (4.1.3): guessing one of at most 20 open invites, valid for 7
 * days, through the per-address rate limit is out of reach even from many
 * addresses (a million tries a day: about 1 in 6 million over a week).
 */
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'
const ID_LENGTH = 10

const inviteId = z.string().regex(new RegExp(`^[${ALPHABET}]{${ID_LENGTH}}$`))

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
  403: json(error, 'Not allowed'),
  409: json(error, 'The stored state changed or already exists'),
  410: json(error, 'The invite is used, expired or cancelled'),
  429: json(error, 'Too many requests'),
}
const ok = json(z.object({ ok: z.literal(true) }), 'Done')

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

/** Only the web app may use an invite, and not too often from one address. */
async function inviteUseAllowed(c: Context<Env>) {
  const origin = c.req.header('Origin')
  if (!origin || !trustedOrigins(c.env).includes(origin))
    return c.json({ error: 'Untrusted origin' }, 403)
  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
  const { success } = await c.env.AUTH_RATE_LIMITER.limit({
    key: `${ip}:/api/v1/invites/use`,
  })
  if (!success) {
    c.header('Retry-After', '60')
    return c.json({ error: 'Too many requests' }, 429)
  }
  return undefined
}

function newId() {
  const limit = 256 - (256 % ALPHABET.length)
  let id = ''
  while (id.length < ID_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    for (const byte of bytes)
      if (byte < limit && id.length < ID_LENGTH)
        id += ALPHABET[byte % ALPHABET.length]
  }
  return id
}

invitesApp.openapi(
  createRoute({
    method: 'post',
    path: '/',
    responses: {
      201: json(z.object({ id: z.string(), expiresAt: z.number() }), 'Created'),
      ...errors,
    },
  }),
  async (c) => {
    const user = await signedIn(c, true)
    if (user instanceof Response) return user
    if (!isOwner(c.env, user))
      return c.json({ error: 'Only the operator invites new accounts' }, 403)
    const now = Date.now()
    const open = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM invite
      WHERE inviter_id = ? AND used_at IS NULL AND expires_at > ?`,
    )
      .bind(user.id, now)
      .first<{ n: number }>()
    if ((open?.n ?? 0) >= MAX_OPEN)
      return c.json({ error: 'Too many open invites' }, 429)
    const id = newId()
    const expiresAt = now + TTL_MS
    // No code any more: the column stays for the table's older rows.
    await c.env.DB.prepare(
      `INSERT INTO invite (id, inviter_id, kind, code_hmac, created_at,
        expires_at) VALUES (?, ?, ?, '', ?, ?)`,
    )
      .bind(id, user.id, ACCOUNT_INVITE, now, expiresAt)
      .run()
    return c.json({ id, expiresAt }, 201)
  },
)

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
              createdAt: z.number(),
              expiresAt: z.number(),
              usedAt: z.number().nullable(),
              invitee: z
                .object({ id: z.string(), name: z.string() })
                .nullable(),
            }),
          ),
        }),
        'The invites the signed-in user created',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const user = await signedIn(c, false)
    if (user instanceof Response) return user
    const { results } = await c.env.DB.prepare(
      `SELECT i.id, i.created_at, i.expires_at, i.used_at, i.used_by,
        u.name AS invitee_name
      FROM invite i LEFT JOIN persona u ON u.id = i.used_by
      WHERE i.inviter_id = ? AND i.kind = ? ORDER BY i.created_at DESC`,
    )
      .bind(user.id, ACCOUNT_INVITE)
      .all<{
        id: string
        created_at: number
        expires_at: number
        used_at: number | null
        used_by: string | null
        invitee_name: string | null
      }>()
    return c.json(
      {
        invites: results.map((row) => ({
          id: row.id,
          createdAt: row.created_at,
          expiresAt: row.expires_at,
          usedAt: row.used_at,
          invitee: row.used_by
            ? { id: row.used_by, name: row.invitee_name ?? '' }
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
    request: { params: z.object({ id: z.string().max(64) }) },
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
    method: 'get',
    path: '/{id}',
    request: { params: z.object({ id: inviteId }) },
    responses: {
      200: json(
        z.object({ inviter: z.string() }),
        'The invite can be used; who sent it',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const refused = await inviteUseAllowed(c)
    if (refused) return refused
    const row = await c.env.DB.prepare(
      `SELECT u.name FROM invite i JOIN persona u ON u.id = i.inviter_id
      WHERE i.id = ? AND i.kind = ? AND i.used_at IS NULL
        AND i.expires_at > ?`,
    )
      .bind(c.req.valid('param').id, ACCOUNT_INVITE, Date.now())
      .first<{ name: string }>()
    if (!row) return c.json({ error: 'This invite cannot be used' }, 410)
    return c.json({ inviter: row.name }, 200)
  },
)

invitesApp.openapi(
  createRoute({
    method: 'post',
    path: '/{id}/redeem',
    request: {
      params: z.object({ id: inviteId }),
      ...body(
        z
          .object({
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
    const refused = await inviteUseAllowed(c)
    if (refused) return refused
    const { id } = c.req.valid('param')
    const input = c.req.valid('json')
    const now = Date.now()
    // Only one request can take the invite.
    const claimed = await c.env.DB.prepare(
      `UPDATE invite SET used_at = ?
      WHERE id = ? AND kind = ? AND used_at IS NULL AND expires_at > ?`,
    )
      .bind(now, id, ACCOUNT_INVITE, now)
      .run()
    if (claimed.meta.changes !== 1)
      return c.json({ error: 'This invite cannot be used' }, 410)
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
    // The invite page sends the derived login password (2.5). Both rows
    // are bookkeeping: the account exists and is signed in either way (the
    // login form tries the derived value first), so a failure here must
    // not turn into an error that leaves the new user stranded.
    try {
      await c.env.DB.batch([
        c.env.DB.prepare(`UPDATE invite SET used_by = ? WHERE id = ?`).bind(
          created,
          id,
        ),
        markDerived(c.env.DB, created),
      ])
    } catch (cause) {
      console.error('Recording the used invite failed', cause)
    }
    for (const cookie of response.headers.getSetCookie())
      c.header('Set-Cookie', cookie, { append: true })
    return c.json({ userId: created }, 201)
  },
)
