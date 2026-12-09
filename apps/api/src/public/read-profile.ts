import { handlePattern, publicVisibility } from '../personas/persona-rules'
import type { PublicApp } from './public-app'
import { shelfViewOf } from '../../../shared/list-view'
import type { PublicAccount, PublicBook } from '../../../shared/public-account'

interface PublicRow {
  id: string
  handle: string
  name: string
  bio: string
  icon_type: string | null
  icon_version: number
  body: string | null
}

export function routeReadProfile(publicApp: PublicApp) {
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
    const shelf = row.body
      ? (JSON.parse(row.body) as { books: PublicBook[]; view?: unknown })
      : undefined
    const account: PublicAccount = {
      handle: row.handle,
      name: row.name,
      bio: row.bio,
      // Shown from the portfolio's own path, never the persona's ID.
      iconVersion: row.icon_type ? row.icon_version : null,
      books: shelf?.books ?? [],
      view: shelfViewOf(shelf?.view),
    }
    return c.json(account)
  })
}
