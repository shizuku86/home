import type { ProfilesApp } from './profiles-app'
import { switchIcon } from './switch-icon'

/** `DELETE /me/icon`: the acting persona goes without an icon. */
export function routeDeleteIcon(profilesApp: ProfilesApp) {
  profilesApp.delete('/me/icon', async (c) => {
    const me = c.get('profilePersonaId')
    // The row first: should removing the image then fail, nothing points to
    // it any more.
    const { previous } = await switchIcon(
      c.env.DB,
      { user: c.get('profileUserId'), persona: me },
      null,
    )
    if (previous) await c.env.MEDIA.delete(previous).catch(() => undefined)
    return c.body(null, 204)
  })
}
