import { toBase64Url } from '../inbox/base64url'

// The connection of ChatGPT to a user: OAuth 2.1 codes and tokens, random
// and kept only as their hashes, so the database alone opens nothing.

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const lifetimes = {
  code: 5 * MINUTE,
  access: HOUR,
  // Renewed with every use: a connection not used this long ends.
  refresh: 90 * 24 * HOUR,
} as const

/**
 * A refresh token is replaced when used. Used again this soon it may be
 * the same client, its answer lost: it is answered anew, in place of the
 * first answer (`newTokens`). Later, it is a copy.
 */
const REUSE_GRACE = MINUTE

type Kind = keyof typeof lifetimes

const bytes = (text: string) => new TextEncoder().encode(text)
const sha256 = async (text: string) =>
  toBase64Url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(text))),
  )

const newToken = () =>
  `ha_${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`
/** Shaped as one of ours: anything else is not looked up. */
const isToken = (value: string) => /^ha_[\w-]{43}$/.test(value)

async function issue(
  db: D1Database,
  grantId: string,
  kind: Kind,
  now: number,
  challenge: string | null = null,
) {
  const token = newToken()
  const statement = db
    .prepare(
      `INSERT INTO assistant_token (hash, grant_id, kind, challenge, expires_at)
      VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(await sha256(token), grantId, kind, challenge, now + lifetimes[kind])
  return { token, statement }
}

/** The user allowed it: a code for ChatGPT to take up. */
export async function allow(
  db: D1Database,
  request: {
    userId: string
    clientId: string
    redirectUri: string
    challenge: string
  },
  now: number,
) {
  const id = crypto.randomUUID()
  const code = await issue(db, id, 'code', now, request.challenge)
  await db.batch([
    // Those allowed before and never taken up.
    db
      .prepare(
        `DELETE FROM assistant_grant WHERE user_id = ? AND connected_at IS NULL`,
      )
      .bind(request.userId),
    db
      .prepare(
        `INSERT INTO assistant_grant
          (id, user_id, client_id, redirect_uri, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(id, request.userId, request.clientId, request.redirectUri, now),
    code.statement,
  ])
  return code.token
}

export interface Tokens {
  access: string
  refresh: string
  /** Seconds the access token is good for. */
  expiresIn: number
}

/**
 * A new pair, the only one that renews: any other refresh token of the
 * grant not used yet is marked as used long ago, so that whoever still
 * holds it ends the grant by using it. Of a client and a thief with the
 * same token, both never keep a line of their own.
 */
async function newTokens(
  db: D1Database,
  grantId: string,
  now: number,
  also: D1PreparedStatement[] = [],
): Promise<Tokens> {
  const access = await issue(db, grantId, 'access', now)
  const refresh = await issue(db, grantId, 'refresh', now)
  await db.batch([
    ...also,
    db
      .prepare(
        `DELETE FROM assistant_token WHERE grant_id = ? AND expires_at <= ?`,
      )
      .bind(grantId, now),
    db
      .prepare(
        `UPDATE assistant_token SET used_at = 0
        WHERE grant_id = ? AND kind = 'refresh' AND used_at IS NULL`,
      )
      .bind(grantId),
    access.statement,
    refresh.statement,
  ])
  return {
    access: access.token,
    refresh: refresh.token,
    expiresIn: lifetimes.access / 1000,
  }
}

const end = (db: D1Database, grantId: string) =>
  db.prepare(`DELETE FROM assistant_grant WHERE id = ?`).bind(grantId).run()

/** Marks a code or refresh token used, once: what it was before. */
async function take(
  db: D1Database,
  token: string,
  kind: 'code' | 'refresh',
  now: number,
) {
  if (!isToken(token)) return undefined
  const hash = await sha256(token)
  const row = await db
    .prepare(
      `SELECT t.grant_id, t.challenge, g.user_id, g.client_id, g.redirect_uri
      FROM assistant_token t JOIN assistant_grant g ON g.id = t.grant_id
      WHERE t.hash = ? AND t.kind = ? AND t.expires_at > ?`,
    )
    .bind(hash, kind, now)
    .first<{
      grant_id: string
      challenge: string | null
      user_id: string
      client_id: string
      redirect_uri: string
    }>()
  if (!row) return undefined
  // Of two at once, only one finds it unused.
  const { meta } = await db
    .prepare(
      `UPDATE assistant_token SET used_at = ? WHERE hash = ? AND used_at IS NULL`,
    )
    .bind(now, hash)
    .run()
  if (meta.changes) return { ...row, usedAt: undefined }
  const used = await db
    .prepare(`SELECT used_at FROM assistant_token WHERE hash = ?`)
    .bind(hash)
    .first<{ used_at: number }>()
  return used ? { ...row, usedAt: used.used_at } : undefined
}

/** Tokens for a code; undefined when it is not good, or not for them. */
export async function takeUp(
  db: D1Database,
  sent: {
    code: string
    clientId: string
    redirectUri: string
    verifier: string
  },
  now: number,
) {
  const code = await take(db, sent.code, 'code', now)
  if (!code) return undefined
  if (code.usedAt !== undefined) {
    // Used twice: one of the two had a copy, so neither keeps it.
    await end(db, code.grant_id)
    return undefined
  }
  if (
    code.client_id !== sent.clientId ||
    code.redirect_uri !== sent.redirectUri ||
    code.challenge !== (await sha256(sent.verifier))
  )
    return undefined
  return newTokens(db, code.grant_id, now, [
    db
      .prepare(`UPDATE assistant_grant SET connected_at = ? WHERE id = ?`)
      .bind(now, code.grant_id),
    // The connection before this one ends.
    db
      .prepare(`DELETE FROM assistant_grant WHERE user_id = ? AND id <> ?`)
      .bind(code.user_id, code.grant_id),
  ])
}

/** New tokens for a refresh token, which is replaced. */
export async function renew(
  db: D1Database,
  sent: { refresh: string; clientId: string },
  now: number,
) {
  const token = await take(db, sent.refresh, 'refresh', now)
  if (!token || token.client_id !== sent.clientId) return undefined
  if (token.usedAt === undefined) return newTokens(db, token.grant_id, now)
  if (now - token.usedAt > REUSE_GRACE) {
    await end(db, token.grant_id)
    return undefined
  }
  return newTokens(db, token.grant_id, now, [
    // The first answer's access token goes with it.
    db
      .prepare(
        `DELETE FROM assistant_token WHERE grant_id = ? AND kind = 'access'`,
      )
      .bind(token.grant_id),
  ])
}

/** The user an access token acts for. */
export async function userOf(
  db: D1Database,
  authorization: string | undefined,
  now: number,
) {
  const token = /^Bearer (\S+)$/i.exec(authorization ?? '')?.[1]
  if (!token || !isToken(token)) return undefined
  const row = await db
    .prepare(
      `SELECT g.user_id FROM assistant_token t
      JOIN assistant_grant g ON g.id = t.grant_id
      WHERE t.hash = ? AND t.kind = 'access' AND t.expires_at > ?`,
    )
    .bind(await sha256(token), now)
    .first<{ user_id: string }>()
  return row?.user_id
}

/** Since when ChatGPT is connected; null when it is not. */
export async function connectedAt(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      `SELECT connected_at FROM assistant_grant
      WHERE user_id = ? AND connected_at IS NOT NULL`,
    )
    .bind(userId)
    .first<{ connected_at: number }>()
  return row?.connected_at ?? null
}

/** Ends the user's connection and all its tokens. */
export async function disconnect(db: D1Database, userId: string) {
  await db
    .prepare(`DELETE FROM assistant_grant WHERE user_id = ?`)
    .bind(userId)
    .run()
}
