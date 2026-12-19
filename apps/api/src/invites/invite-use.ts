import type { Context } from 'hono'
import { makesSessionsHere } from '../http/session-host'
import { trustedOrigins } from '../origins'
import type { InvitesEnv } from './invites-app'

/** Only the web app may use an invite, and not too often from one address. */
export async function inviteUseAllowed(c: Context<InvitesEnv>) {
  // Signing up here signs in: only where sessions are made.
  if (!makesSessionsHere(c.env, c.req.url))
    return c.json({ error: 'Sign in on the web app' }, 403)
  const origin = c.req.header('Origin')
  if (!origin || !trustedOrigins(c.env).includes(origin))
    return c.json({ error: 'Untrusted origin' }, 403)
  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
  const { success } = await c.env.AUTH_RATE_LIMITER.limit({
    key: `${ip}:/api/v1/invites/use`,
  })
  if (!success) {
    c.header('Retry-After', '60')
    return c.json({ error: 'Too many requests' }, 429)
  }
  return undefined
}
