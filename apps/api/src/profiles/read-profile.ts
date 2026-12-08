import { iconUrl } from './icon-url'
import type { ProfileRow } from './icon-url'
import type { ProfilesApp } from './profiles-app'

/** `GET /me`: the acting persona's profile. */
export function routeReadProfile(profilesApp: ProfilesApp) {
  profilesApp.get('/me', async (c) => {
    const me = c.get('profilePersonaId')
    const row = await c.env.DB.prepare(
      `SELECT name, bio, icon_type, icon_version FROM persona WHERE id = ?`,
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
}
