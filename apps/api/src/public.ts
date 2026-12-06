import { Hono } from 'hono'

import { createAuth } from './auth'
import { trustedOrigins } from './origins'
import { actingPersona, handlePattern, publicVisibility } from './personas'
import type { PhotoBindings } from './record-photos'

// Public accounts (docs/accounts-design.md 4, A3): a persona made public
// has a plain-text copy of its shelf, written by the owner's browser and
// read by anyone, signed in or not (portfolio.shizuku86.com/@handle).
// Only its profile and the books it shows are public: never sleep.

/** The largest copy accepted, and the most books in it. */
export const maxShelfBytes = 1024 * 1024
export const maxShelfBooks = 5000

export interface PublicBook {
  title: string
  subtitle: string | null
  authors: string[]
  seriesName: string | null
  volumeNumber: string | null
  publisher: string | null
  coverImageUrl: string | null
  tags: string[]
  readingStatus: string
  rating: number | null
  isbn13: string | null
  label: string | null
  labelNumber: string | null
  genres: string[]
  language: string | null
  publishedDate: string | null
  addedOn: string | null
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && [...value].length <= max

/** A string up to `max` characters, or null: undefined if neither. */
function optional(value: unknown, max: number) {
  if (value === undefined || value === null) return null
  return isText(value, max) ? value : undefined
}

function texts(value: unknown, count: number, max: number) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > count) return undefined
  return value.every((v) => isText(v, max)) ? value : undefined
}

function coverUrl(value: unknown) {
  const text = optional(value, 2000)
  if (text === undefined || text === null) return text
  try {
    return new URL(text).protocol === 'https:' ? text : undefined
  } catch {
    return undefined
  }
}

/**
 * The book as it is kept: only the known fields, each checked, so nothing
 * else the browser sent is stored or served. Undefined if anything is off.
 */
function bookOf(value: unknown): PublicBook | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const b = value as Record<string, unknown>
  const book = {
    title: isText(b.title, 500) && b.title ? b.title : undefined,
    subtitle: optional(b.subtitle, 500),
    authors: texts(b.authors, 50, 200),
    seriesName: optional(b.seriesName, 500),
    volumeNumber: optional(b.volumeNumber, 50),
    publisher: optional(b.publisher, 200),
    coverImageUrl: coverUrl(b.coverImageUrl),
    tags: texts(b.tags, 50, 100),
    readingStatus: isText(b.readingStatus, 40) ? b.readingStatus : undefined,
    rating:
      b.rating === null || b.rating === undefined
        ? null
        : typeof b.rating === 'number' &&
            Number.isFinite(b.rating) &&
            b.rating >= 0 &&
            b.rating <= 10
          ? b.rating
          : undefined,
    isbn13: optional(b.isbn13, 20),
    label: optional(b.label, 200),
    labelNumber: optional(b.labelNumber, 50),
    genres: texts(b.genres, 20, 60),
    language: optional(b.language, 20),
    publishedDate: optional(b.publishedDate, 20),
    addedOn:
      b.addedOn === undefined || b.addedOn === null
        ? null
        : typeof b.addedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.addedOn)
          ? b.addedOn
          : undefined,
  }
  return Object.values(book).includes(undefined)
    ? undefined
    : (book as PublicBook)
}

/** `{"shelf":1,"books":[...]}` as the browser sends it, checked. */
export function shelfOf(value: unknown) {
  if (typeof value !== 'object' || value === null) return undefined
  const { shelf, books } = value as { shelf?: unknown; books?: unknown }
  if (shelf !== 1 || !Array.isArray(books) || books.length > maxShelfBooks)
    return undefined
  const checked = books.map(bookOf)
  if (checked.includes(undefined)) return undefined
  return { shelf: 1 as const, books: checked as PublicBook[] }
}

type Env = {
  Bindings: PhotoBindings
  Variables: { publicUserId: string; publicPersonaId: string }
}

export const publicApp = new Hono<Env>()

// Writing: the web app only, for the user it was prepared for, as one of
// the user's personas (as in profiles.ts).
publicApp.use('/me/*', async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  const origin = c.req.header('Origin')
  if (!origin || !trustedOrigins(c.env).includes(origin))
    return c.json({ error: 'Untrusted origin' }, 403)
  const expected = c.req.header('X-Expected-User')
  if (!expected) return c.json({ error: 'Invalid request' }, 400)
  if (expected !== session.user.id)
    return c.json({ error: 'The signed-in user changed' }, 409)
  const persona = await actingPersona(
    c.env.DB,
    session.user.id,
    c.req.header('X-Persona'),
  )
  if (!persona) return c.json({ error: 'Not your persona' }, 403)
  c.set('publicUserId', session.user.id)
  c.set('publicPersonaId', persona)
  return next()
})

/**
 * Replaces the persona's public shelf. Kept only while the persona is
 * public, checked in the same statement: a copy sent as it stops being
 * public is not kept (409).
 */
publicApp.put('/me/shelf', async (c) => {
  const declared = c.req.header('Content-Length')
  if (declared && Number(declared) > maxShelfBytes)
    return c.json({ error: 'Too large' }, 413)
  const text = await c.req.text()
  if (text.length > maxShelfBytes) return c.json({ error: 'Too large' }, 413)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return c.json({ error: 'Invalid request' }, 400)
  }
  const shelf = shelfOf(parsed)
  if (!shelf) return c.json({ error: 'Invalid request' }, 400)
  const result = await c.env.DB.prepare(
    `INSERT INTO public_shelf (persona_id, body, updated_at)
    SELECT id, ?, ? FROM persona
    WHERE id = ? AND user_id = ? AND visibility = ?
    ON CONFLICT (persona_id) DO UPDATE SET
      body = excluded.body, updated_at = excluded.updated_at
    WHERE public_shelf.body <> excluded.body`,
  )
    .bind(
      JSON.stringify(shelf),
      Date.now(),
      c.get('publicPersonaId'),
      c.get('publicUserId'),
      publicVisibility,
    )
    .run()
  if (result.meta.changes === 0) {
    // Unchanged, or not public: tell the two apart.
    const shown = await c.env.DB.prepare(
      `SELECT 1 FROM persona WHERE id = ? AND visibility = ?`,
    )
      .bind(c.get('publicPersonaId'), publicVisibility)
      .first()
    if (!shown) return c.json({ error: 'Not public' }, 409)
  }
  return c.json({ ok: true as const })
})

interface PublicRow {
  id: string
  handle: string
  name: string
  bio: string
  icon_type: string | null
  icon_version: number
  body: string | null
}

/** `GET /{handle}`: a public persona's profile and shelf, for anyone. */
publicApp.get('/:handle', async (c) => {
  const handle = c.req.param('handle')
  if (!handlePattern.test(handle)) return c.json({ error: 'Not found' }, 404)
  const row = await c.env.DB.prepare(
    `SELECT p.id, p.handle, p.name, p.bio, p.icon_type, p.icon_version, s.body
    FROM persona p LEFT JOIN public_shelf s ON s.persona_id = p.id
    WHERE p.handle = ? AND p.visibility = ?`,
  )
    .bind(handle, publicVisibility)
    .first<PublicRow>()
  if (!row) return c.json({ error: 'Not found' }, 404)
  c.header('Cache-Control', 'no-store')
  c.header('X-Robots-Tag', 'noindex')
  return c.json({
    handle: row.handle,
    name: row.name,
    bio: row.bio,
    // Shown from the portfolio's own path, never the persona's ID.
    iconVersion: row.icon_type ? row.icon_version : null,
    books: row.body
      ? (JSON.parse(row.body) as { books: PublicBook[] }).books
      : [],
  })
})

/** `GET /{handle}/icon`: a public persona's icon, for anyone. */
publicApp.get('/:handle/icon', async (c) => {
  const handle = c.req.param('handle')
  if (!handlePattern.test(handle)) return c.json({ error: 'Not found' }, 404)
  const row = await c.env.DB.prepare(
    `SELECT icon_key, icon_type FROM persona WHERE handle = ? AND visibility = ?`,
  )
    .bind(handle, publicVisibility)
    .first<{ icon_key: string | null; icon_type: string | null }>()
  if (!row?.icon_key || !row.icon_type)
    return c.json({ error: 'Not found' }, 404)
  const object = await c.env.MEDIA.get(row.icon_key)
  if (!object) return c.json({ error: 'Not found' }, 404)
  return c.body(object.body, 200, {
    'Content-Type': row.icon_type,
    'Content-Disposition': 'inline',
    // It stops being served the moment the persona is no longer public.
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  })
})
