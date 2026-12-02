import { Hono } from 'hono'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { trustedOrigins } from './origins'
import { apiOrigin, sniffPhotoType } from './record-photos'
import type { PhotoBindings } from './record-photos'

// Profiles (docs/e2ee-design.md 4.10): the display name, a short
// self-introduction and an icon, shown to every signed-in user (the
// accounts are few and invited). Not encrypted, as the name never was.

/** The longest display name and self-introduction, in characters. */
export const maxNameLength = 40
export const maxBioLength = 400
/** The web app sends a 256-pixel square; this leaves room to spare. */
export const maxIconBytes = 256 * 1024

type Env = { Bindings: PhotoBindings; Variables: { profileUserId: string } }

export const profilesApp = new Hono<Env>()

profilesApp.use('*', async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  if (c.req.method !== 'GET') {
    // Only the web app changes a profile (a request without an Origin was
    // not sent by a browser page), and for the user it was prepared for.
    const origin = c.req.header('Origin')
    if (!origin || !trustedOrigins(c.env).includes(origin))
      return c.json({ error: 'Untrusted origin' }, 403)
    const expected = c.req.header('X-Expected-User')
    if (!expected) return c.json({ error: 'Invalid request' }, 400)
    if (expected !== session.user.id)
      return c.json({ error: 'The signed-in user changed' }, 409)
  }
  c.set('profileUserId', session.user.id)
  return next()
})

export interface ProfileRow {
  bio: string | null
  icon_type: string | null
  icon_version: number | null
}

/** Where a person's icon is shown from; null without one. */
export function iconUrl(
  env: AuthBindings,
  userId: string,
  row: Pick<ProfileRow, 'icon_type' | 'icon_version'> | null,
) {
  return row?.icon_type
    ? `${apiOrigin(env)}/api/v1/profiles/${encodeURIComponent(userId)}/icon?v=${row.icon_version}`
    : null
}

/** Trims, folds line breaks to `\n` and drops control characters. */
function cleanText(value: unknown, keepLines: boolean) {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/\r\n?/g, '\n')
    .replace(keepLines ? /[^\P{Cc}\n]/gu : /\p{Cc}/gu, '')
    .trim()
  return keepLines ? text.replace(/\n{3,}/g, '\n\n') : text
}

profilesApp.get('/me', async (c) => {
  const me = c.get('profileUserId')
  const row = await c.env.DB.prepare(
    `SELECT u.name, p.bio, p.icon_type, p.icon_version FROM user u
    LEFT JOIN profile p ON p.user_id = u.id WHERE u.id = ?`,
  )
    .bind(me)
    .first<ProfileRow & { name: string }>()
  if (!row) return c.json({ error: 'Not found' }, 404)
  c.header('Cache-Control', 'no-store')
  return c.json({
    id: me,
    name: row.name,
    bio: row.bio ?? '',
    iconUrl: iconUrl(c.env, me, row),
  })
})

profilesApp.put('/me', async (c) => {
  const me = c.get('profileUserId')
  const body = await c.req.json<unknown>().catch(() => null)
  const input = (body ?? {}) as { name?: unknown; bio?: unknown }
  const name = cleanText(input.name, false)
  const bio = cleanText(input.bio ?? '', true)
  if (
    !name ||
    [...name].length > maxNameLength ||
    bio === undefined ||
    [...bio].length > maxBioLength
  )
    return c.json({ error: 'Invalid request' }, 400)
  const at = Date.now()
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE user SET name = ?, updated_at = ? WHERE id = ?`,
    ).bind(name, at, me),
    c.env.DB.prepare(
      `INSERT INTO profile (user_id, bio, updated_at) VALUES (?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET bio = excluded.bio,
        updated_at = excluded.updated_at`,
    ).bind(me, bio, at),
  ])
  return c.json({ ok: true as const })
})

/**
 * Points the profile at `next` (or at no icon), from the icon it had: the
 * key, type and version change together, and only if no other upload
 * changed them meanwhile. Returns the key replaced, to be removed.
 */
async function switchIcon(
  db: D1Database,
  userId: string,
  next: { key: string; type: string } | null,
) {
  await db
    .prepare(
      `INSERT INTO profile (user_id, updated_at) VALUES (?, ?)
      ON CONFLICT (user_id) DO NOTHING`,
    )
    .bind(userId, Date.now())
    .run()
  for (;;) {
    const current = await db
      .prepare(`SELECT icon_key FROM profile WHERE user_id = ?`)
      .bind(userId)
      .first<{ icon_key: string | null }>()
    const previous = current?.icon_key ?? null
    const row = await db
      .prepare(
        `UPDATE profile SET icon_key = ?, icon_type = ?,
          icon_version = icon_version + 1, updated_at = ?
        WHERE user_id = ? AND icon_key IS ?
        RETURNING icon_type, icon_version`,
      )
      .bind(next?.key ?? null, next?.type ?? null, Date.now(), userId, previous)
      .first<ProfileRow>()
    if (row) return { previous, row }
  }
}

profilesApp.put('/me/icon', async (c) => {
  const me = c.get('profileUserId')
  const declared = c.req.header('Content-Length')
  if (declared && Number(declared) > maxIconBytes)
    return c.json({ error: 'Icon too large' }, 413)
  const bytes = new Uint8Array(await c.req.arrayBuffer())
  if (bytes.byteLength > maxIconBytes)
    return c.json({ error: 'Icon too large' }, 413)
  // What the bytes really are: a declared type alone could let an SVG or
  // an HTML page through.
  const type = sniffPhotoType(bytes)
  if (!type) return c.json({ error: 'Not a JPEG, PNG or WebP image' }, 415)
  // Each icon under a key of its own, pointed to only once it is stored:
  // an icon URL never shows other bytes than those of its version.
  const key = `icons/${me}/${crypto.randomUUID()}`
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type } })
  let switched
  try {
    switched = await switchIcon(c.env.DB, me, { key, type })
  } catch (error) {
    await c.env.MEDIA.delete(key)
    throw error
  }
  if (switched.previous)
    await c.env.MEDIA.delete(switched.previous).catch(() => undefined)
  return c.json({ iconUrl: iconUrl(c.env, me, switched.row) })
})

profilesApp.delete('/me/icon', async (c) => {
  const me = c.get('profileUserId')
  // The row first: should removing the image then fail, nothing points to
  // it any more.
  const { previous } = await switchIcon(c.env.DB, me, null)
  if (previous) await c.env.MEDIA.delete(previous).catch(() => undefined)
  return c.body(null, 204)
})

/**
 * `GET /{id}/icon?v=N`: anyone signed in may see anyone's icon. A URL names
 * one version, so the browser may keep it for good while `v` is current.
 */
profilesApp.get('/:id/icon', async (c) => {
  const id = c.req.param('id')
  const row = await c.env.DB.prepare(
    `SELECT icon_key, icon_type, icon_version FROM profile WHERE user_id = ?`,
  )
    .bind(id)
    .first<ProfileRow & { icon_key: string | null }>()
  if (!row?.icon_key || !row.icon_type)
    return c.json({ error: 'Not found' }, 404)
  const object = await c.env.MEDIA.get(row.icon_key)
  if (!object) return c.json({ error: 'Not found' }, 404)
  const current = c.req.query('v') === String(row.icon_version)
  return c.body(object.body, 200, {
    'Content-Type': row.icon_type,
    'Content-Disposition': 'inline',
    'Cache-Control': current
      ? 'private, max-age=31536000, immutable'
      : 'private, no-cache',
    // Shown by the web app, a sibling of this API on the same site.
    'Cross-Origin-Resource-Policy': 'same-site',
  })
})
