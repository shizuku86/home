import { publicVisibility } from '../personas/persona-rules'
import type { PublicApp } from './public-app'
import { maxShelfBytes } from './shelf-limits'
import { readAtOf } from './read-at'
import { shelfOf } from './shelf-of'

export function routePutShelf(publicApp: PublicApp) {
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
}
