import { Hono } from 'hono'
import type { Context, Next } from 'hono'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { foodSealedState } from './food-sealed'
import { trustedOrigins } from './origins'

/**
 * Photos of meal and cooking records. The images live in a private R2
 * bucket and are only ever served through the API, to their owner, after
 * the session is checked: there is no public URL.
 */
export type PhotoBindings = AuthBindings & { MEDIA: R2Bucket }

export type RecordKind = 'meal' | 'cooking'

/** Photos one record can have. */
export const photosPerRecord = 6
/** The largest image accepted; the web app shrinks photos well below it. */
export const maxPhotoBytes = 5 * 1024 * 1024

const photoTypes = ['image/jpeg', 'image/png', 'image/webp'] as const
type PhotoType = (typeof photoTypes)[number]

/**
 * What the bytes really are, from their first bytes: a declared type alone
 * could let an SVG or HTML page through, to be opened as one.
 */
export function sniffPhotoType(bytes: Uint8Array): PhotoType | null {
  const starts = (...values: number[]) =>
    values.every((value, index) => bytes[index] === value)
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.slice(from, to))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

export const photoUrl = (apiOrigin: string, id: string) =>
  `${apiOrigin}/api/v1/photos/${id}`

export interface PhotoRow {
  id: string
  record_id: string
}

/** The photos of the given records, in the order they were added. */
export async function photosOf(
  db: D1Database,
  userId: string,
  kind: RecordKind,
  recordIds: string[],
) {
  const byRecord = new Map<string, string[]>()
  if (!recordIds.length) return byRecord
  const rows = await db
    .prepare(
      `SELECT id, record_id FROM record_photo
       WHERE user_id = ? AND record_kind = ?
         AND record_id IN (SELECT value FROM json_each(?))
       ORDER BY created_at, id`,
    )
    .bind(userId, kind, JSON.stringify(recordIds))
    .all<PhotoRow>()
  for (const row of rows.results) {
    const list = byRecord.get(row.record_id)
    if (list) list.push(row.id)
    else byRecord.set(row.record_id, [row.id])
  }
  return byRecord
}

/**
 * `POST /{id}/photos` and `DELETE /{id}/photos/{photoId}` for one kind of
 * record, mounted next to the record's own routes. The body of a POST is
 * the image itself (`Content-Type: image/jpeg`, `image/png` or
 * `image/webp`).
 */
export function recordPhotoRoutes(
  kind: RecordKind,
  table: 'meal_record' | 'cooking_record',
) {
  const app = new Hono<{
    Bindings: PhotoBindings
    Variables: { userId: string }
  }>()

  // Only the web app adds or removes photos: a request must say where it
  // comes from, and be from there (a request without an Origin was not
  // sent by a browser page).
  const fromWebApp = async (
    c: Context<{ Bindings: PhotoBindings }>,
    next: Next,
  ) => {
    const origin = c.req.header('Origin')
    if (!origin || !trustedOrigins(c.env).includes(origin))
      return c.json({ error: 'Untrusted origin' }, 403)
    await next()
  }
  app.post('/:id/photos', fromWebApp)
  app.delete('/:id/photos/:photoId', fromWebApp)

  app.post('/:id/photos', async (c) => {
    const userId = c.get('userId')
    // Moved to encrypted storage: a page left open from before must not
    // change the plaintext photos.
    if (await foodSealedState(c.env.DB, userId))
      return c.json({ error: 'The records are encrypted now' }, 410)
    const recordId = c.req.param('id')
    const record = await c.env.DB.prepare(
      `SELECT id FROM ${table} WHERE id = ? AND user_id = ?`,
    )
      .bind(recordId, userId)
      .first()
    if (!record) return c.json({ error: 'Not found' }, 404)

    const declared = c.req.header('Content-Length')
    if (declared && Number(declared) > maxPhotoBytes)
      return c.json({ error: 'Photo too large' }, 413)
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    if (bytes.byteLength > maxPhotoBytes)
      return c.json({ error: 'Photo too large' }, 413)
    const type = sniffPhotoType(bytes)
    if (!type) return c.json({ error: 'Not a JPEG, PNG or WebP image' }, 415)

    const count = await c.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM record_photo
       WHERE user_id = ? AND record_kind = ? AND record_id = ?`,
    )
      .bind(userId, kind, recordId)
      .first<{ count: number }>()
    if ((count?.count ?? 0) >= photosPerRecord)
      return c.json({ error: 'Too many photos' }, 409)

    const id = crypto.randomUUID()
    const key = `photos/${userId}/${id}`
    await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type } })
    let added: boolean
    try {
      // Counted and added in one statement, so two uploads at once cannot
      // both find room for a sixth photo.
      const result = await c.env.DB.prepare(
        `INSERT INTO record_photo
           (id, user_id, record_kind, record_id, object_key, content_type, size, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?
         WHERE (SELECT COUNT(*) FROM record_photo
                WHERE user_id = ? AND record_kind = ? AND record_id = ?) < ?`,
      )
        .bind(
          id,
          userId,
          kind,
          recordId,
          key,
          type,
          bytes.byteLength,
          Date.now(),
          userId,
          kind,
          recordId,
          photosPerRecord,
        )
        .run()
      added = result.meta.changes > 0
    } catch (error) {
      // No row, no image: never leave one behind without the other.
      await c.env.MEDIA.delete(key)
      throw error
    }
    if (!added) {
      await c.env.MEDIA.delete(key)
      return c.json({ error: 'Too many photos' }, 409)
    }
    return c.json({ id, url: photoUrl(apiOrigin(c.env), id) }, 201)
  })

  app.delete('/:id/photos/:photoId', async (c) => {
    const userId = c.get('userId')
    // Moved to encrypted storage: a page left open from before must not
    // change the plaintext photos.
    if (await foodSealedState(c.env.DB, userId))
      return c.json({ error: 'The records are encrypted now' }, 410)
    const row = await c.env.DB.prepare(
      `SELECT object_key FROM record_photo
       WHERE id = ? AND user_id = ? AND record_kind = ? AND record_id = ?`,
    )
      .bind(c.req.param('photoId'), userId, kind, c.req.param('id'))
      .first<{ object_key: string }>()
    if (!row) return c.json({ error: 'Not found' }, 404)
    // The image first: if that fails, the row stays and the removal can be
    // tried again, instead of an image no row points to any more.
    await c.env.MEDIA.delete(row.object_key)
    await c.env.DB.prepare(
      'DELETE FROM record_photo WHERE id = ? AND user_id = ?',
    )
      .bind(c.req.param('photoId'), userId)
      .run()
    return c.body(null, 204)
  })

  return app
}

export function apiOrigin(env: AuthBindings) {
  return env.API_ORIGIN ?? 'https://api.shizuku86.com'
}

/**
 * `GET /api/v1/photos/{id}`: the image, to its owner only. An id never
 * changes its image, so the browser may keep it for good; it is private,
 * so no shared cache keeps it.
 */
export const photosApp = new Hono<{ Bindings: PhotoBindings }>()

photosApp.get('/:id', async (c) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  const row = await c.env.DB.prepare(
    'SELECT object_key, content_type FROM record_photo WHERE id = ? AND user_id = ?',
  )
    .bind(c.req.param('id'), session.user.id)
    .first<{ object_key: string; content_type: string }>()
  if (!row) return c.json({ error: 'Not found' }, 404)
  const object = await c.env.MEDIA.get(row.object_key)
  if (!object) return c.json({ error: 'Not found' }, 404)
  return c.body(object.body, 200, {
    'Content-Type': row.content_type,
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, max-age=31536000, immutable',
    // Shown by the web app, a sibling of this API on the same site.
    'Cross-Origin-Resource-Policy': 'same-site',
  })
})
