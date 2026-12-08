import { cleanText, maxBioLength, maxNameLength } from './profile-text'
import type { ProfilesApp } from './profiles-app'

/** `PUT /me`: changes the acting persona's name and self-introduction. */
export function routePutProfile(profilesApp: ProfilesApp) {
  profilesApp.put('/me', async (c) => {
    const user = c.get('profileUserId')
    const me = c.get('profilePersonaId')
    const body = await c.req.json<unknown>().catch(() => null)
    const input = (body ?? {}) as { name?: unknown; bio?: unknown }
    const name = cleanText(input.name, false)
    const bio = cleanText(input.bio ?? '', true)
    if (
      !name ||
      [...name].length > maxNameLength ||
      bio === undefined ||
      [...bio].length > maxBioLength
    )
      return c.json({ error: 'Invalid request' }, 400)
    const at = Date.now()
    const update = c.env.DB.prepare(
      `UPDATE persona SET name = ?, bio = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`,
    ).bind(name, bio, at, me, user)
    // The sign-in keeps the first persona's name too (the account menu
    // shows it); an added persona's name is its own.
    await c.env.DB.batch(
      me === user
        ? [
            c.env.DB.prepare(
              `UPDATE user SET name = ?, updated_at = ? WHERE id = ?`,
            ).bind(name, at, user),
            update,
          ]
        : [update],
    )
    return c.json({ ok: true as const })
  })
}
