import type { Context } from 'hono'

import { createAuth } from '../auth'
import type { AuthBindings } from '../auth'
import { trustedOrigins } from '../origins'

/**
 * The signed-in user of a request, or the response refusing it:
 *
 * - 401 without a session;
 * - with `webAppOnly`, 403 unless the page sending it is the web app (a
 *   request without an Origin was not sent by a browser page);
 * - with `write`, 400 unless it names the user the browser prepared it for
 *   (`X-Expected-User`), 409 if the session has switched to someone else
 *   since (another tab), so one user's change never lands on another's
 *   account.
 */
export async function signedInUser<TEnv extends { Bindings: AuthBindings }>(
  c: Context<TEnv>,
  { write, webAppOnly = false }: { write: boolean; webAppOnly?: boolean },
) {
  const user = await sessionUser(c)
  if (!user) return c.json({ error: 'Unauthorized' }, 401)
  if (write && webAppOnly) {
    const origin = c.req.header('Origin')
    if (!origin || !trustedOrigins(c.env).includes(origin))
      return c.json({ error: 'Untrusted origin' }, 403)
  }
  if (write) {
    const expected = c.req.header('X-Expected-User')
    if (!expected) return c.json({ error: 'Invalid request' }, 400)
    if (expected !== user.id)
      return c.json({ error: 'The signed-in user changed' }, 409)
  }
  return user
}

/**
 * The user signed in to the request, if any. For a route that checks it
 * itself, after its input (an OpenAPI handler answers only its own codes).
 */
export async function sessionUser<TEnv extends { Bindings: AuthBindings }>(
  c: Context<TEnv>,
) {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  return session?.user
}

/** A write: anything but reading. */
export const isWrite = (c: Context) => c.req.method !== 'GET'
