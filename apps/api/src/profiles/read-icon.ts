import type { ProfileRow } from './icon-url'
import type { ProfilesApp } from './profiles-app'

/**
 * `GET /{id}/icon?v=N`: anyone signed in may see anyone's icon. A URL names
 * one version, so the browser may keep it for good while `v` is current.
 */
export function routeReadIcon(profilesApp: ProfilesApp) {
  profilesApp.get('/:id/icon', async (c) => {
    const id = c.req.param('id')
    const row = await c.env.DB.prepare(
      `SELECT icon_key, icon_type, icon_version FROM persona WHERE id = ?`,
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
}
