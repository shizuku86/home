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
  /** A magazine issue (雑誌): its 雑誌コード and 号. Books have none. */
  magazine: PublicMagazine | null
}

export interface PublicMagazine {
  code: string
  year: number
  issue: number
  week: number | null
  extra: boolean
}

const whole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max

/** A magazine issue, or null for a book: undefined if it is off. */
function magazineOf(value: unknown): PublicMagazine | null | undefined {
  if (value === undefined || value === null) return null
  if (typeof value !== 'object') return undefined
  const m = value as Record<string, unknown>
  if (
    typeof m.code !== 'string' ||
    !/^\d{5}$/.test(m.code) ||
    !whole(m.year, 1900, 2099) ||
    !whole(m.issue, 0, 99) ||
    !(m.week === null || m.week === undefined || whole(m.week, 1, 5)) ||
    !(m.extra === undefined || typeof m.extra === 'boolean')
  )
    return undefined
  return {
    code: m.code,
    year: m.year,
    issue: m.issue,
    week: m.week ?? null,
    extra: m.extra ?? false,
  }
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
    magazine: magazineOf(b.magazine),
  }
  return Object.values(book).includes(undefined)
    ? undefined
    : (book as PublicBook)
}

/**
 * The library index the books were read at: a copy is kept only while the
 * library is still at it (no write since), so a tab holding older books
 * cannot put back a book taken off meanwhile.
 */
function readAtOf(value: unknown) {
  if (typeof value !== 'object' || value === null) return undefined
  const { audienceId, epoch, version } = value as Record<string, unknown>
  const counter = (v: unknown) =>
    typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : undefined
  if (typeof audienceId !== 'string' || audienceId.length > 64) return undefined
  const e = counter(epoch)
  const n = counter(version)
  return e === undefined || n === undefined
    ? undefined
    : { audienceId, epoch: e, version: n }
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
  // Counted in bytes as sent, not in characters.
  const bytes = await c.req.arrayBuffer()
  if (bytes.byteLength > maxShelfBytes)
    return c.json({ error: 'Too large' }, 413)
  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return c.json({ error: 'Invalid request' }, 400)
  }
  const shelf = shelfOf(parsed)
  const readAt = readAtOf((parsed as { readAt?: unknown } | null)?.readAt)
  if (!shelf || !readAt) return c.json({ error: 'Invalid request' }, 400)
  const user = c.get('publicUserId')
  const persona = c.get('publicPersonaId')
  // Kept only while the persona is public and the user's library is still
  // at the index the books were read at (its newest epoch).
  const result = await c.env.DB.prepare(
    `INSERT INTO public_shelf (persona_id, body, updated_at)
    SELECT p.id, ?1, ?2 FROM persona p
    WHERE p.id = ?3 AND p.user_id = ?4 AND p.visibility = ?5
      AND EXISTS (
        SELECT 1 FROM owner_index i JOIN audience a ON a.id = i.audience_id
        WHERE i.audience_id = ?6 AND a.owner_id = ?4 AND i.epoch = ?7
          AND i.version = ?8
          AND i.epoch = (SELECT MAX(epoch) FROM owner_index
            WHERE audience_id = ?6))
    ON CONFLICT (persona_id) DO UPDATE SET
      body = excluded.body, updated_at = excluded.updated_at
    WHERE public_shelf.body <> excluded.body`,
  )
    .bind(
      JSON.stringify(shelf),
      Date.now(),
      persona,
      user,
      publicVisibility,
      readAt.audienceId,
      readAt.epoch,
      readAt.version,
    )
    .run()
  if (result.meta.changes === 0) {
    // Unchanged, not public, or read before the library last changed.
    const row = await c.env.DB.prepare(
      `SELECT
        (SELECT 1 FROM persona WHERE id = ?1 AND visibility = ?2) AS shown,
        (SELECT body FROM public_shelf WHERE persona_id = ?1) AS body`,
    )
      .bind(persona, publicVisibility)
      .first<{ shown: number | null; body: string | null }>()
    if (!row?.shown) return c.json({ error: 'Not public' }, 409)
    if (row.body !== JSON.stringify(shelf))
      return c.json({ error: 'Stale' }, 409)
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
    // Not kept anywhere: gone the moment the persona is no longer public.
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
})
