import { handlePattern, publicVisibility } from '../personas/persona-rules'
import type { PublicApp } from './public-app'

export function routeReadIcon(publicApp: PublicApp) {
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
}
