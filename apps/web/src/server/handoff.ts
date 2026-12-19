/**
 * The Workers that answer some paths of the web app's origin in its place:
 * the API (apps/api) under /api, and the admin site (apps/admin) at
 * /admin. They share this origin so the session cookie, kept by this host
 * alone (`__Host-`), reaches them, and no other subdomain of shizuku86.com
 * can read or overwrite it (docs/architecture.md).
 */
export type Handoff = 'API' | 'ADMIN'

/** Which Worker answers `pathname`; none for the app's own pages. */
export function handoffOf(pathname: string): Handoff | undefined {
  if (pathname === '/api' || pathname.startsWith('/api/')) return 'API'
  if (pathname === '/admin') return 'ADMIN'
  return undefined
}
