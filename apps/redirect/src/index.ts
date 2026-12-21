import { siteAssociation, siteAssociationPath } from './site-association'

// The bare domains. `shizuku86.com` is the passkeys' Relying Party ID: it
// answers the file iOS reads to let the app use them (docs/ios-app-design.md
// 7) and sends everything else to the site. `sizuku86.com` (and www) is a
// misspelling, sent to `shizuku86.com`.

const CANONICAL_HOST = 'shizuku86.com'
const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`
const SITE_ORIGIN = 'https://home.shizuku86.com'

const moved = (source: URL, origin: string) =>
  Response.redirect(new URL(source.pathname + source.search, origin).href, 308)

export default {
  fetch(request: Request): Response {
    const source = new URL(request.url)
    if (source.hostname !== CANONICAL_HOST)
      return moved(source, CANONICAL_ORIGIN)
    if (source.pathname === siteAssociationPath)
      // Served as it is: iOS does not follow redirects for this file.
      return Response.json(siteAssociation, {
        headers: { 'Cache-Control': 'public, max-age=3600' },
      })
    return moved(source, SITE_ORIGIN)
  },
}
