import type { BetterAuthOptions } from 'better-auth/minimal'

/**
 * The cookies of a deployed API: `__Host-`, so a browser keeps them for the
 * web app's host alone (no Domain, path `/`, HTTPS only) and no other
 * subdomain of shizuku86.com can set one in their place. better-auth's own
 * `useSecureCookies` would put `__Secure-` before the name, so it is off
 * and `secure` is set here instead.
 */
export const hostOnlyCookies = {
  cookiePrefix: '__Host-better-auth',
  useSecureCookies: false,
  defaultCookieAttributes: { secure: true, path: '/' },
} satisfies BetterAuthOptions['advanced']
