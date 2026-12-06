import { Hono } from 'hono'
import { z } from '@hono/zod-openapi'

import { signedIn } from './signed-in'
import type { SignedInEnv } from './signed-in'

// Encrypted photos (docs/e2ee-design.md stage 7): the browser encrypts
// them before sending and decrypts them after reading, so the server keeps
// bytes it cannot read; their keys are inside the encrypted records.

const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

/** The largest encrypted blob: a shrunk photo and the cipher's overhead. */
export const maxBlobBytes = 5 * 1024 * 1024 + 1024
/** Blobs one user may keep. */
export const blobsPerUser = 20_000

/**
 * Where a blob's bytes are: their digest is part of the key, so bytes are
 * never replaced, and a row names only bytes that were stored.
 */
const blobKey = (owner: string, id: string, digest: string) =>
  `blobs/${owner}/${id}/${digest}`

async function digestOf(bytes: Uint8Array) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('')
}

type BlobRow = { owner_id: string; digest: string }

/**
 * `/api/v1/blobs/{id}`: encrypted bytes, kept for their owner. The id is
 * chosen by the browser (the cipher binds it), and a blob never changes:
 * PUT creates it once (sending the same bytes again is accepted), DELETE
 * removes it.
 */
export const blobsApp = new Hono<SignedInEnv>()
blobsApp.use('*', signedIn)

blobsApp.put('/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  if (!uuid.safeParse(id).success)
    return c.json({ error: 'Invalid request' }, 400)
  const declared = c.req.header('Content-Length')
  if (declared && Number(declared) > maxBlobBytes)
    return c.json({ error: 'Too large' }, 413)
  const bytes = new Uint8Array(await c.req.arrayBuffer())
  if (bytes.byteLength > maxBlobBytes)
    return c.json({ error: 'Too large' }, 413)
  if (!bytes.byteLength) return c.json({ error: 'Invalid request' }, 400)
  const digest = await digestOf(bytes)
  const db = c.env.DB
  const kept = () =>
    db
      .prepare('SELECT owner_id, digest FROM sealed_blob WHERE id = ?')
      .bind(id)
      .first<BlobRow>()
  const same = (row: BlobRow) =>
    row.owner_id === userId && row.digest === digest
  const existing = await kept()
  // Sent again after an answer was lost: the same bytes are already kept.
  if (existing)
    return same(existing)
      ? c.body(null, 204)
      : c.json({ error: 'Conflict' }, 409)
  const { count } = (await db
    .prepare('SELECT COUNT(*) AS count FROM sealed_blob WHERE owner_id = ?')
    .bind(userId)
    .first<{ count: number }>()) ?? { count: 0 }
  if (count >= blobsPerUser) return c.json({ error: 'Too many' }, 409)
  // The bytes first, then the row: a row only ever names stored bytes.
  const key = blobKey(userId, id, digest)
  await c.env.MEDIA.put(key, bytes, {
    httpMetadata: { contentType: 'application/octet-stream' },
  })
  const added = await db
    .prepare(
      `INSERT INTO sealed_blob (id, owner_id, size, digest, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5
       WHERE (SELECT COUNT(*) FROM sealed_blob WHERE owner_id = ?2) < ?6
       ON CONFLICT(id) DO NOTHING`,
    )
    .bind(id, userId, bytes.byteLength, digest, Date.now(), blobsPerUser)
    .run()
  if (added.meta.changes) return c.body(null, 201)
  // Another request took the id (or the last place) meanwhile.
  const winner = await kept()
  if (winner && same(winner)) return c.body(null, 204)
  await c.env.MEDIA.delete(key)
  return c.json({ error: 'Conflict' }, 409)
})

blobsApp.get('/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const row = await c.env.DB.prepare(
    'SELECT digest FROM sealed_blob WHERE id = ? AND owner_id = ?',
  )
    .bind(id, userId)
    .first<{ digest: string }>()
  if (!row) return c.json({ error: 'Not found' }, 404)
  const object = await c.env.MEDIA.get(blobKey(userId, id, row.digest))
  if (!object) return c.json({ error: 'Not found' }, 404)
  return c.body(object.body, 200, {
    'Content-Type': 'application/octet-stream',
    // A blob never changes; it is private, so no shared cache keeps it.
    'Cache-Control': 'private, max-age=31536000, immutable',
  })
})

blobsApp.delete('/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const row = await c.env.DB.prepare(
    'DELETE FROM sealed_blob WHERE id = ? AND owner_id = ? RETURNING digest',
  )
    .bind(id, userId)
    .first<{ digest: string }>()
  // The row first: should deleting the bytes fail, nothing names them.
  if (row) await c.env.MEDIA.delete(blobKey(userId, id, row.digest))
  return c.body(null, 204)
})
