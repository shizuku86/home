import type { Context } from 'hono'
import { createApiApp } from '../http/api-app'
import { errorResponse } from '../http/openapi-responses'
import { signedInUser } from '../http/signed-in-user'
import type { AuthBindings } from '../auth'

export type InvitesEnv = { Bindings: AuthBindings }
type User = { id: string; email: string; name: string }

export const inviteErrors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Not allowed'),
  409: errorResponse('The stored state changed or already exists'),
  410: errorResponse('The invite is used, expired or cancelled'),
  429: errorResponse('Too many requests'),
}

/** The invites app: never cached. */
export function createInvitesApp() {
  const invitesApp = createApiApp<InvitesEnv>()
  invitesApp.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return invitesApp
}

export type InvitesApp = ReturnType<typeof createInvitesApp>

/**
 * The signed-in user. A write must name the user the browser prepared it
 * for (as in keys.ts), so a session switched in another tab cannot act.
 */
export async function signedIn(c: Context<InvitesEnv>, write: boolean) {
  const user = await signedInUser(c, { write })
  return user instanceof Response ? user : (user as User)
}
