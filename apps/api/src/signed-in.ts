import type { Context, Next } from 'hono'

import { createAuth } from './auth'
import type { ApiBindings } from './bindings'

/** The environment of routes that need a signed-in user. */
export type SignedInEnv = {
  Bindings: ApiBindings
  Variables: { userId: string }
}

/**
 * Lets only a signed-in user through (401 otherwise), as `userId`; the
 * answers are never kept by a cache.
 */
export async function signedIn(c: Context<SignedInEnv>, next: Next) {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  c.set('userId', session.user.id)
  c.header('Cache-Control', 'no-store')
  await next()
}
