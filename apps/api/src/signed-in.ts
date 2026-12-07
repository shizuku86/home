import type { Context, Next } from 'hono'

import { signedInUser } from './http/signed-in-user'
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
  const user = await signedInUser(c, { write: false })
  if (user instanceof Response) return user
  c.set('userId', user.id)
  c.header('Cache-Control', 'no-store')
  await next()
}
