import { normalizePublishedDate } from '../../shared/book-metadata'

import type { AuthBindings } from './auth'
import { googleCover } from './book-lookup'

export type WatchKind = 'series' | 'author' | 'keyword'

export interface Watch {
  id: string
  kind: WatchKind
  query: string
}

export interface FoundRelease {
  isbn13: string
  title: string
  authors: string[]
  publisher: string | null
  publishedDate: string | null
  coverImageUrl: string | null
}

/** How far back a "new" release may be. Future dates are always kept. */
export const releaseWindowDays = 90

/** Watches created from the library, per genre. */
const autoWatchSql = {
  // Comics: the series is the work, so its next volume is the news.
  series: `SELECT DISTINCT s.name AS query FROM book b
           INNER JOIN book_series s ON s.id = b.series_id
           WHERE b.user_id = ?
             AND EXISTS (SELECT 1 FROM json_each(b.genres) WHERE value = 'manga')`,
  // Novels and non-fiction: follow the author. Light-novel series are
  // stored as labels (電撃文庫), which would match a whole imprint.
  author: `SELECT DISTINCT a.name AS query FROM book_author a
           INNER JOIN book b ON b.id = a.book_id
           WHERE b.user_id = ?
             AND EXISTS (
               SELECT 1 FROM json_each(b.genres)
               WHERE value IN ('novel', 'light_novel', 'nonfiction')
             )
             AND (a.role IS NULL OR a.role = '著者')`,
} as const

/** Add auto watches for series and authors that are new in the library. */
export async function syncAutoWatches(db: D1Database, userId: string) {
  const now = Date.now()
  const rows = await Promise.all(
    (Object.keys(autoWatchSql) as (keyof typeof autoWatchSql)[]).map(
      async (kind) => {
        const result = await db
          .prepare(autoWatchSql[kind])
          .bind(userId)
          .all<{ query: string }>()
        return result.results.map((row) => ({ kind, query: row.query }))
      },
    ),
  )
  const statements = rows.flat().map(({ kind, query }) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO release_watch
         (id, user_id, kind, query, origin, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'auto', 1, ?, ?)`,
      )
      .bind(crypto.randomUUID(), userId, kind, query, now, now),
  )
  if (statements.length > 0) await db.batch(statements)
}

/** Compare names and titles ignoring width, case, and spaces. */
export function comparable(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s・･]+/g, '')
}

/** Upper bound of a partial date: `2026` → `2026-12-31`, `2026-11` → `2026-11-31`. */
function latestDay(date: string) {
  if (/^\d{4}$/.test(date)) return `${date}-12-31`
  if (/^\d{4}-\d{2}$/.test(date)) return `${date}-31`
  return date
}

export function isRecent(
  publishedDate: string | null,
  today: Date,
  windowDays = releaseWindowDays,
) {
  if (!publishedDate) return false
  const cutoff = new Date(today.getTime() - windowDays * 86_400_000)
    .toISOString()
    .slice(0, 10)
  return latestDay(publishedDate) >= cutoff
}

/** Does a found book really belong to the watch (not just a loose hit)? */
export function matchesWatch(watch: Watch, found: FoundRelease) {
  const query = comparable(watch.query)
  if (watch.kind === 'series') return comparable(found.title).includes(query)
  if (watch.kind === 'author')
    return found.authors.some((author) => comparable(author) === query)
  return comparable(found.title).includes(query)
}

function googleQuery(watch: Watch) {
  const value = watch.query.replace(/"/g, '')
  if (watch.kind === 'series') return `intitle:"${value}"`
  if (watch.kind === 'author') return `inauthor:"${value}"`
  return value
}

type UnknownRecord = Record<string, unknown>
const record = (value: unknown): UnknownRecord =>
  value !== null && typeof value === 'object' ? (value as UnknownRecord) : {}
const text = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : null

export function parseGoogleReleases(payload: unknown): FoundRelease[] {
  const items = record(payload).items
  if (!Array.isArray(items)) return []
  return items.flatMap((item) => {
    const volume = record(record(item).volumeInfo)
    const identifiers = Array.isArray(volume.industryIdentifiers)
      ? volume.industryIdentifiers.map(record)
      : []
    const isbn13 = identifiers.find(
      (identifier) => text(identifier.type) === 'ISBN_13',
    )?.identifier
    const title = text(volume.title)
    if (typeof isbn13 !== 'string' || !title) return []
    const subtitle = text(volume.subtitle)
    return [
      {
        isbn13,
        title: subtitle ? `${title} ${subtitle}` : title,
        authors: Array.isArray(volume.authors)
          ? volume.authors.map(text).filter((name): name is string => !!name)
          : [],
        publisher: text(volume.publisher),
        publishedDate: normalizePublishedDate(text(volume.publishedDate)),
        coverImageUrl: googleCover(volume),
      },
    ]
  })
}

/** Search Google Books for one watch, newest first. */
export async function searchReleases(
  watch: Watch,
  apiKey: string,
  today = new Date(),
): Promise<FoundRelease[]> {
  const params = new URLSearchParams({
    q: googleQuery(watch),
    orderBy: 'newest',
    maxResults: '20',
    printType: 'books',
    key: apiKey,
  })
  const response = await fetch(
    `https://www.googleapis.com/books/v1/volumes?${params}`,
    { signal: AbortSignal.timeout(8_000) },
  )
  if (!response.ok) throw new Error(`Google Books returned ${response.status}`)
  return parseGoogleReleases(await response.json()).filter(
    (found) =>
      matchesWatch(watch, found) && isRecent(found.publishedDate, today),
  )
}

/** Watches checked per run; keeps a daily run well inside the API quota. */
export const watchesPerRun = 40
/**
 * Google Books searches per user and UTC day for release checks. The key's
 * daily quota is shared with book lookups, so checks must not use it up.
 */
export const dailySearchesPerUser = 200
/** Searches across all users in one cron run. */
export const cronSearchBudget = 400
/** Minimum time between two manual checks. */
export const manualCooldownMs = 10 * 60_000

export type Reservation =
  | { status: 'reserved'; searches: number }
  | { status: 'cooldown'; retryAfterSeconds: number }
  | { status: 'exhausted' }
  | { status: 'busy' }

/**
 * Reserve up to `want` searches for one user. The final UPDATE only applies if
 * the row is unchanged since it was read (compare-and-set), so two checks
 * running at once cannot both spend the same budget; the loser gets `busy`.
 */
export async function reserveSearches(
  db: D1Database,
  userId: string,
  want: number,
  { manual, now = Date.now() }: { manual: boolean; now?: number },
): Promise<Reservation> {
  const day = new Date(now).toISOString().slice(0, 10)
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO release_check (user_id, day, searches, last_manual_at)
         VALUES (?, ?, 0, 0)`,
      )
      .bind(userId, day),
    db
      .prepare(
        'UPDATE release_check SET day = ?, searches = 0 WHERE user_id = ? AND day != ?',
      )
      .bind(day, userId, day),
  ])
  const row = await db
    .prepare(
      'SELECT searches, last_manual_at FROM release_check WHERE user_id = ?',
    )
    .bind(userId)
    .first<{ searches: number; last_manual_at: number }>()
  if (!row) return { status: 'busy' }
  if (manual && now - row.last_manual_at < manualCooldownMs) {
    return {
      status: 'cooldown',
      retryAfterSeconds: Math.ceil(
        (row.last_manual_at + manualCooldownMs - now) / 1000,
      ),
    }
  }
  const searches = Math.min(want, dailySearchesPerUser - row.searches)
  if (searches <= 0) return { status: 'exhausted' }
  const result = await db
    .prepare(
      `UPDATE release_check
       SET searches = searches + ?, last_manual_at = ?
       WHERE user_id = ? AND day = ? AND searches = ? AND last_manual_at = ?`,
    )
    .bind(
      searches,
      manual ? now : row.last_manual_at,
      userId,
      day,
      row.searches,
      row.last_manual_at,
    )
    .run()
  return result.meta.changes > 0
    ? { status: 'reserved', searches }
    : { status: 'busy' }
}

export type CheckResult =
  | { status: 'checked'; added: number; searches: number }
  | Exclude<Reservation, { status: 'reserved' }>
  | { status: 'disabled' }

/**
 * Check the least recently checked watches of one user and store new finds.
 * Books the user already owns are skipped.
 */
export async function checkReleases(
  env: AuthBindings,
  userId: string,
  {
    manual = false,
    maxSearches = watchesPerRun,
    today = new Date(),
  }: { manual?: boolean; maxSearches?: number; today?: Date } = {},
): Promise<CheckResult> {
  const apiKey = env.GOOGLE_BOOKS_API_KEY
  if (!apiKey) return { status: 'disabled' }
  const db = env.DB
  await syncAutoWatches(db, userId)
  const enabled = await db
    .prepare(
      'SELECT COUNT(*) AS count FROM release_watch WHERE user_id = ? AND enabled = 1',
    )
    .bind(userId)
    .first<{ count: number }>()
  const want = Math.min(maxSearches, watchesPerRun, enabled?.count ?? 0)
  if (want === 0) return { status: 'checked', added: 0, searches: 0 }
  const reservation = await reserveSearches(db, userId, want, {
    manual,
    now: today.getTime(),
  })
  if (reservation.status !== 'reserved') return reservation

  const [watches, owned] = await Promise.all([
    db
      .prepare(
        `SELECT id, kind, query FROM release_watch
         WHERE user_id = ? AND enabled = 1
         ORDER BY last_checked_at IS NOT NULL, last_checked_at
         LIMIT ?`,
      )
      .bind(userId, reservation.searches)
      .all<Watch>(),
    db
      .prepare(
        'SELECT isbn13 FROM book WHERE user_id = ? AND isbn13 IS NOT NULL',
      )
      .bind(userId)
      .all<{ isbn13: string }>(),
  ])
  const ownedIsbns = new Set(owned.results.map((row) => row.isbn13))
  let added = 0
  for (const watch of watches.results) {
    const now = Date.now()
    let found: FoundRelease[] = []
    try {
      found = await searchReleases(watch, apiKey, today)
    } catch {
      // Try this watch again on the next run.
      continue
    }
    const statements = found
      .filter((release) => !ownedIsbns.has(release.isbn13))
      .map((release) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO release_item
             (id, user_id, watch_id, isbn13, title, authors, publisher,
              published_date, cover_image_url, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            userId,
            watch.id,
            release.isbn13,
            release.title,
            release.authors.join('、') || null,
            release.publisher,
            release.publishedDate,
            release.coverImageUrl,
            now,
            now,
          ),
      )
    statements.push(
      db
        .prepare(
          'UPDATE release_watch SET last_checked_at = ? WHERE id = ? AND user_id = ?',
        )
        .bind(now, watch.id, userId),
    )
    const results = await db.batch(statements)
    added += results
      .slice(0, -1)
      .reduce((total, result) => total + result.meta.changes, 0)
  }
  return { status: 'checked', added, searches: watches.results.length }
}

/**
 * Cron entry point: check accounts within one shared search budget. Users whose
 * watches waited longest go first, so when the budget runs out, the ones left
 * over are at the front of the next run instead of being skipped every day.
 */
export async function checkAllReleases(env: AuthBindings) {
  const users = await env.DB.prepare(
    `SELECT u.id FROM user u
     LEFT JOIN release_watch w ON w.user_id = u.id AND w.enabled = 1
     GROUP BY u.id
     ORDER BY MIN(w.last_checked_at) IS NOT NULL, MIN(w.last_checked_at), u.id`,
  ).all<{ id: string }>()
  let budget = cronSearchBudget
  for (const { id } of users.results) {
    if (budget <= 0) break
    const result = await checkReleases(env, id, { maxSearches: budget })
    if (result.status === 'checked') budget -= result.searches
  }
}
