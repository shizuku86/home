import { sniffPhotoType } from '../../../shared/photo-type'
import { iconUrl } from './icon-url'
import type { ProfilesApp } from './profiles-app'
import { switchIcon } from './switch-icon'

/** The web app sends a 256-pixel square; this leaves room to spare. */
export const maxIconBytes = 256 * 1024

/** `PUT /me/icon`: a new icon for the acting persona. */
export function routePutIcon(profilesApp: ProfilesApp) {
  profilesApp.put('/me/icon', async (c) => {
    const me = c.get('profilePersonaId')
    const declared = c.req.header('Content-Length')
    if (declared && Number(declared) > maxIconBytes)
      return c.json({ error: 'Icon too large' }, 413)
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    if (bytes.byteLength > maxIconBytes)
      return c.json({ error: 'Icon too large' }, 413)
    // What the bytes really are: a declared type alone could let an SVG or
    // an HTML page through.
    const type = sniffPhotoType(bytes)
    if (!type) return c.json({ error: 'Not a JPEG, PNG or WebP image' }, 415)
    // Each icon under a key of its own, pointed to only once it is stored:
    // an icon URL never shows other bytes than those of its version.
    const key = `icons/${me}/${crypto.randomUUID()}`
    await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type } })
    let switched
    try {
      switched = await switchIcon(
        c.env.DB,
        { user: c.get('profileUserId'), persona: me },
        { key, type },
      )
    } catch (error) {
      await c.env.MEDIA.delete(key)
      throw error
    }
    if (switched.previous)
      await c.env.MEDIA.delete(switched.previous).catch(() => undefined)
    return c.json({ iconUrl: iconUrl(c.env, me, switched.row) })
  })
}
