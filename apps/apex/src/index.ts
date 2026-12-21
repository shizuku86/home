import { siteAssociation, siteAssociationPath } from './site-association'

// shizuku86.com itself (docs/ios-app-design.md 7): the passkeys' Relying
// Party ID. It answers the file iOS reads to let the app use them, and
// sends everything else to the site.

const SITE_ORIGIN = 'https://home.shizuku86.com'

export default {
  fetch(request: Request): Response {
    const url = new URL(request.url)
    if (url.pathname === siteAssociationPath)
      // Served as it is: iOS does not follow redirects for this file.
      return Response.json(siteAssociation, {
        headers: { 'Cache-Control': 'public, max-age=3600' },
      })
    return Response.redirect(
      new URL(url.pathname + url.search, SITE_ORIGIN).href,
      308,
    )
  },
}
