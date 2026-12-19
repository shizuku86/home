import type { MiddlewareHandler } from 'hono'

import type { AuthBindings } from '../auth'

/**
 * The names the session cookies had while they were sent to every
 * subdomain of shizuku86.com (`Domain=shizuku86.com`). Since they are kept
 * by home.shizuku86.com alone (`__Host-`, auth-cookies.ts), these are only
 * left over, and the API no longer reads them.
 */
const sharedPrefix = '__Secure-better-auth'

/** The left-over shared cookies a request carries, by name. */
export function sharedCookieNames(cookieHeader: string | undefined) {
  const names = new Set<string>()
  for (const part of (cookieHeader ?? '').split(';')) {
    const name = part.split('=', 1)[0].trim()
    if (name.startsWith(sharedPrefix)) names.add(name)
  }
  return [...names]
}

/** A Set-Cookie that drops one left-over shared cookie. */
export function expiredSharedCookie(name: string) {
  return `${name}=; Domain=shizuku86.com; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`
}

/**
 * Drops the left-over shared cookies on any answer of the production API,
 * so a browser stops sending them to every subdomain. Only production set
 * them; staging's never left their own host.
 */
export const expireSharedCookies: MiddlewareHandler<{
  Bindings: AuthBindings
}> = async (c, next) => {
  await next()
  // As in origins.ts, an app run without bindings (tests) is not production.
  const env = c.env as AuthBindings | undefined
  if (env?.ENVIRONMENT !== 'production') return
  const names = sharedCookieNames(c.req.header('Cookie'))
  if (!names.length) return
  for (const name of names)
    c.header('Set-Cookie', expiredSharedCookie(name), { append: true })
}
